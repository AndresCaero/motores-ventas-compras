/**
 * Dinero y tipo de cambio (ADR-0002).
 *
 * Reglas:
 * - Los montos son enteros en centavos de su moneda. Nunca `float`.
 * - El tipo de cambio es "Bs por 1 USD" con 4 decimales y se maneja como
 *   entero en diezmilésimas (`rateE4`): 6,9600 → 69600.
 * - Toda conversión entre Bs y USD pasa por este módulo, con aritmética
 *   entera (`bigint`) y redondeo bancario (mitad al par).
 * - Cada operación se convierte con SU tipo de cambio, nunca con el de hoy.
 */

export type Currency = "BOB" | "USD";

export type Money = { cents: number; currency: Currency };

/** Monto de una operación junto con el tipo de cambio de esa operación. */
export type OperationAmount = Money & { rateE4: number };

export type BothCurrencies = { bobCents: number; usdCents: number };

export class MoneyError extends Error {}

/** Escala del tipo de cambio: 4 decimales. */
export const RATE_SCALE = 10_000;
/** Rango aceptado de Bs por 1 USD (1,0000 a 100,0000). */
export const MIN_RATE_E4 = 1 * RATE_SCALE;
export const MAX_RATE_E4 = 100 * RATE_SCALE;

const CURRENCY_PREFIX: Record<Currency, string> = { BOB: "Bs", USD: "$us" };
const GROUPING = new Intl.NumberFormat("es-BO", { useGrouping: true, maximumFractionDigits: 0 });

// ---------------------------------------------------------------------
//  Aritmética entera
// ---------------------------------------------------------------------

/** División entera con redondeo bancario: la mitad exacta va al número par. */
export function divRoundHalfEven(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new MoneyError("División entre cero.");
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;

  let q = n / d;
  const twiceRemainder = (n % d) * 2n;
  if (twiceRemainder > d || (twiceRemainder === d && q % 2n === 1n)) q += 1n;

  return negative ? -q : q;
}

function assertCents(value: number, label = "El monto"): void {
  if (!Number.isSafeInteger(value)) {
    throw new MoneyError(`${label} debe ser un entero en centavos.`);
  }
}

function toSafeNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new MoneyError("El monto es demasiado grande.");
  }
  return Number(value);
}

// ---------------------------------------------------------------------
//  Tipo de cambio
// ---------------------------------------------------------------------

/**
 * Devuelve `null` si el tipo de cambio (en diezmilésimas) es válido,
 * o el mensaje de error para mostrar al usuario.
 */
export function validateExchangeRate(rateE4: number): string | null {
  // Debe venir de parseRate (entero en diezmilésimas), nunca de un float.
  if (!Number.isSafeInteger(rateE4)) {
    return "Tipo de cambio inválido: debe ser un entero en diezmilésimas.";
  }
  if (rateE4 < MIN_RATE_E4 || rateE4 > MAX_RATE_E4) {
    return `El tipo de cambio debe estar entre ${formatRate(MIN_RATE_E4)} y ${formatRate(MAX_RATE_E4)} Bs por 1 USD.`;
  }
  return null;
}

function assertRate(rateE4: number): void {
  const error = validateExchangeRate(rateE4);
  if (error) throw new MoneyError(error);
}

/**
 * Lee un tipo de cambio ("6.96", "6,9612", 6.97 o un `Decimal` de Prisma)
 * y lo devuelve en diezmilésimas, sin pasar por `float`.
 */
export function parseRate(value: string | number | { toString(): string }): number {
  const text = String(value).trim().replace(",", ".");
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(text);
  if (!match) {
    throw new MoneyError("Tipo de cambio inválido: use hasta 4 decimales, p. ej. 6,96.");
  }
  const [, whole, fraction = ""] = match;
  const rateE4 = toSafeNumber(BigInt(whole) * BigInt(RATE_SCALE) + BigInt(fraction.padEnd(4, "0")));
  if (rateE4 <= 0) throw new MoneyError("El tipo de cambio debe ser mayor a cero.");
  return rateE4;
}

function splitRate(rateE4: number): [string, string] {
  const whole = Math.trunc(rateE4 / RATE_SCALE);
  const fraction = String(rateE4 % RATE_SCALE).padStart(4, "0");
  return [String(whole), fraction];
}

/** 69600 → "6,9600" (para mostrar). */
export function formatRate(rateE4: number): string {
  return splitRate(rateE4).join(",");
}

/** 69600 → "6.9600": valor exacto para guardar en el `Decimal(10,4)` de la base. */
export function rateToDecimalString(rateE4: number): string {
  if (!Number.isSafeInteger(rateE4) || rateE4 <= 0) {
    throw new MoneyError("El tipo de cambio debe ser un entero en diezmilésimas mayor a cero.");
  }
  return splitRate(rateE4).join(".");
}

// ---------------------------------------------------------------------
//  Conversión
// ---------------------------------------------------------------------

/** Convierte centavos de una moneda a otra con el tipo de cambio dado (Bs por 1 USD). */
export function convertCents(cents: number, from: Currency, to: Currency, rateE4: number): number {
  assertCents(cents);
  assertRate(rateE4);
  if (from === to) return cents;

  const amount = BigInt(cents);
  const rate = BigInt(rateE4);
  const scale = BigInt(RATE_SCALE);

  // USD → Bs: × tipo de cambio. Bs → USD: ÷ tipo de cambio.
  const result =
    from === "USD" ? divRoundHalfEven(amount * rate, scale) : divRoundHalfEven(amount * scale, rate);
  return toSafeNumber(result);
}

/** El mismo monto expresado en Bs y en USD con el tipo de cambio de su operación. */
export function toBothCurrencies(amount: Money, rateE4: number): BothCurrencies {
  return {
    bobCents: convertCents(amount.cents, amount.currency, "BOB", rateE4),
    usdCents: convertCents(amount.cents, amount.currency, "USD", rateE4),
  };
}

/**
 * Margen = venta − costo, en cada moneda. La venta se convierte con el tipo
 * de cambio de la venta y el costo con el de la compra, así que la diferencia
 * cambiaria entre ambas fechas queda dentro del margen.
 */
export function marginBoth(sale: OperationAmount, cost: OperationAmount): BothCurrencies {
  const s = toBothCurrencies(sale, sale.rateE4);
  const c = toBothCurrencies(cost, cost.rateE4);
  return { bobCents: s.bobCents - c.bobCents, usdCents: s.usdCents - c.usdCents };
}

// ---------------------------------------------------------------------
//  Montos de líneas y totales
// ---------------------------------------------------------------------

/** Cantidad × precio unitario, ambos enteros. */
export function lineSubtotalCents(quantity: number, unitCents: number): number {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new MoneyError("La cantidad debe ser un entero mayor a 0.");
  }
  assertCents(unitCents, "El precio unitario");
  if (unitCents < 0) throw new MoneyError("El precio unitario no puede ser negativo.");
  return toSafeNumber(BigInt(quantity) * BigInt(unitCents));
}

export function sumCents(values: readonly number[]): number {
  let total = 0n;
  for (const v of values) {
    assertCents(v);
    total += BigInt(v);
  }
  return toSafeNumber(total);
}

// ---------------------------------------------------------------------
//  Entrada y salida de texto
// ---------------------------------------------------------------------

/**
 * Lee un monto escrito por el usuario ("1234,56" o "1234.56") y lo devuelve
 * en centavos. Sin separador de miles para evitar ambigüedades.
 */
export function parseAmountToCents(input: string): number {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!match) {
    throw new MoneyError("Monto inválido: escriba solo números y hasta 2 decimales, p. ej. 1250,50.");
  }
  const [, whole, fraction = ""] = match;
  return toSafeNumber(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0")));
}

/** 123456 BOB → "Bs 1.234,56"; 123456 USD → "$us 1.234,56". */
export function formatMoney(cents: number, currency: Currency): string {
  assertCents(cents);
  const negative = cents < 0;
  const abs = BigInt(Math.abs(cents));
  const whole = GROUPING.format(abs / 100n);
  const fraction = String(abs % 100n).padStart(2, "0");
  return `${negative ? "-" : ""}${CURRENCY_PREFIX[currency]} ${whole},${fraction}`;
}
