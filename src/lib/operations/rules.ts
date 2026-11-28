/**
 * Reglas de negocio de compras, ventas y pagos (puras, sin base de datos).
 *
 * - Costo de un motor: el de su compra convertido con el TC de esa compra,
 *   más su parte de los costos extra (flete, aduana…) de esa compra.
 * - Costo de un repuesto: promedio ponderado móvil, llevado en Bs y en USD
 *   por separado (cada compra convertida con su propio TC, extras incluidos).
 * - Cada línea de venta guarda una "foto" de su costo en Bs y USD: el margen
 *   histórico no cambia aunque después cambie el promedio.
 * - Cada pago guarda su moneda y su TC; se aplica al saldo en la moneda de la
 *   operación (ADR-0003).
 */
import { toLaPazDateString } from "@/lib/fechas";
import {
  convertCents,
  divRoundHalfEven,
  lineSubtotalCents,
  MoneyError,
  sumCents,
  toBothCurrencies,
  validateExchangeRate,
  type BothCurrencies,
  type Currency,
  type OperationAmount,
} from "@/lib/money/money";

export class OperationError extends Error {}

/** Convierte errores de dinero en errores de operación (mismo mensaje). */
function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof MoneyError) throw new OperationError(e.message);
    throw e;
  }
}

function assertNonNegativeInt(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new OperationError(`${label} inválido.`);
}

function assertPositiveQty(qty: number) {
  if (!Number.isSafeInteger(qty) || qty <= 0) throw new OperationError("La cantidad debe ser un entero mayor a 0.");
}

function assertRate(rateE4: number) {
  const error = validateExchangeRate(rateE4);
  if (error) throw new OperationError(error);
}

const addBoth = (a: BothCurrencies, b: BothCurrencies): BothCurrencies => ({
  bobCents: a.bobCents + b.bobCents,
  usdCents: a.usdCents + b.usdCents,
});

// ---------------------------------------------------------------------
//  Costo promedio
// ---------------------------------------------------------------------

/** Nuevo promedio por unidad después de ingresar `qty` unidades que costaron `totalCents` en total. */
export function averageAfterAdding(stock: number, avgCents: number, qty: number, totalCents: number): number {
  assertNonNegativeInt(stock, "Stock");
  assertNonNegativeInt(avgCents, "Costo promedio");
  assertNonNegativeInt(totalCents, "Costo");
  assertPositiveQty(qty);
  const base = stock === 0 ? 0n : BigInt(stock) * BigInt(avgCents);
  return Number(divRoundHalfEven(base + BigInt(totalCents), BigInt(stock + qty)));
}

/**
 * Promedio después de sacar `qty` unidades que habían entrado por `totalCents`
 * (anulación de una compra). Si no queda stock, conserva el último promedio.
 */
export function averageAfterRemoving(stock: number, avgCents: number, qty: number, totalCents: number): number {
  assertNonNegativeInt(stock, "Stock");
  assertNonNegativeInt(avgCents, "Costo promedio");
  assertNonNegativeInt(totalCents, "Costo");
  assertPositiveQty(qty);
  if (qty > stock) throw new OperationError("No hay stock suficiente para revertir esa compra.");
  const remaining = stock - qty;
  if (remaining === 0) return avgCents;
  const total = BigInt(stock) * BigInt(avgCents) - BigInt(totalCents);
  if (total <= 0n) return 0;
  return Number(divRoundHalfEven(total, BigInt(remaining)));
}

// ---------------------------------------------------------------------
//  Prorrateo
// ---------------------------------------------------------------------

/**
 * Reparte `totalCents` según los pesos con el método del resto mayor: la suma
 * de las partes es exactamente el total. Con pesos en cero reparte parejo.
 */
export function prorate(totalCents: number, weights: number[]): number[] {
  assertNonNegativeInt(totalCents, "Monto a prorratear");
  weights.forEach((w) => assertNonNegativeInt(w, "Peso del prorrateo"));
  if (weights.length === 0) return [];
  const ws = weights.every((w) => w === 0) ? weights.map(() => 1) : weights;
  const sum = ws.reduce((a, b) => a + BigInt(b), 0n);
  const total = BigInt(totalCents);
  const parts = ws.map((w) => (total * BigInt(w)) / sum);
  const remainders = ws.map((w, i) => ({ i, r: (total * BigInt(w)) % sum }));
  let left = Number(total - parts.reduce((a, b) => a + b, 0n));
  remainders.sort((a, b) => (b.r > a.r ? 1 : b.r < a.r ? -1 : a.i - b.i));
  for (const { i } of remainders) {
    if (left <= 0) break;
    parts[i] += 1n;
    left -= 1;
  }
  return parts.map(Number);
}

/** Costo de un motor en Bs y USD: su compra (con el TC de la compra) más su parte de extras. */
export function engineCostBoth(p: {
  subtotalCents: number;
  currency: Currency;
  rateE4: number;
  extraBobCents: number;
  extraUsdCents: number;
}): BothCurrencies {
  const base = wrap(() => toBothCurrencies({ cents: p.subtotalCents, currency: p.currency }, p.rateE4));
  return addBoth(base, { bobCents: p.extraBobCents, usdCents: p.extraUsdCents });
}

// ---------------------------------------------------------------------
//  Compras
// ---------------------------------------------------------------------

export type PurchaseLineInput =
  | { kind: "MOTOR"; serialNumber: string; unitCostCents: number }
  | { kind: "REPUESTO"; sparePartKey: string; quantity: number; unitCostCents: number };

export type BuiltPurchaseLine<L extends PurchaseLineInput = PurchaseLineInput> = L & {
  quantity: number;
  subtotalCents: number;
  /** Costo unitario en ambas monedas con el TC de la compra (sin extras). */
  unitCost: BothCurrencies;
  /** Parte de los costos extra que le toca a la línea. */
  extra: BothCurrencies;
  /** Costo total de la línea: subtotal con el TC de la compra + extras. */
  landed: BothCurrencies;
};

/** Un costo extra de la compra (flete, aduana…), con su propia moneda y TC. */
export type ExtraCostInput = { cents: number; currency: Currency; rateE4: number };

export function buildPurchase<L extends PurchaseLineInput>(input: {
  currency: Currency;
  rateE4: number;
  lines: L[];
  extras?: ExtraCostInput[];
}) {
  assertRate(input.rateE4);
  if (input.lines.length === 0) throw new OperationError("La compra debe tener al menos una línea.");

  const serials = new Set<string>();
  const base = input.lines.map((line) => {
    const quantity = line.kind === "MOTOR" ? 1 : line.quantity;
    if (line.kind === "MOTOR") {
      const serial = line.serialNumber.trim().toUpperCase();
      if (!serial) throw new OperationError("Cada motor necesita su número de motor.");
      if (serials.has(serial)) throw new OperationError(`El número de motor ${serial} está repetido en la compra.`);
      serials.add(serial);
    } else {
      assertPositiveQty(quantity);
    }
    assertNonNegativeInt(line.unitCostCents, "Costo unitario");
    return wrap(() => {
      const subtotalCents = lineSubtotalCents(quantity, line.unitCostCents);
      return {
        ...line,
        quantity,
        subtotalCents,
        unitCost: toBothCurrencies({ cents: line.unitCostCents, currency: input.currency }, input.rateE4),
        subtotalBoth: toBothCurrencies({ cents: subtotalCents, currency: input.currency }, input.rateE4),
      };
    });
  });

  // Costos extra: cada uno convertido con su propio TC, luego prorrateados por subtotal.
  const extrasBoth = (input.extras ?? []).map((x) => {
    assertRate(x.rateE4);
    if (!Number.isSafeInteger(x.cents) || x.cents <= 0) throw new OperationError("Cada costo adicional debe tener un monto mayor a 0.");
    return wrap(() => toBothCurrencies({ cents: x.cents, currency: x.currency }, x.rateE4));
  });
  const extrasTotal: BothCurrencies = {
    bobCents: sumCents(extrasBoth.map((x) => x.bobCents)),
    usdCents: sumCents(extrasBoth.map((x) => x.usdCents)),
  };
  const weights = base.map((l) => l.subtotalCents);
  const extraBob = prorate(extrasTotal.bobCents, weights);
  const extraUsd = prorate(extrasTotal.usdCents, weights);

  const lines: BuiltPurchaseLine<L>[] = base.map(({ subtotalBoth, ...l }, i) => {
    const extra = { bobCents: extraBob[i], usdCents: extraUsd[i] };
    return { ...(l as unknown as L), quantity: l.quantity, subtotalCents: l.subtotalCents, unitCost: l.unitCost, extra, landed: addBoth(subtotalBoth, extra) };
  });

  return { lines, extrasTotal, totalCents: wrap(() => sumCents(lines.map((l) => l.subtotalCents))) };
}

// ---------------------------------------------------------------------
//  Ventas
// ---------------------------------------------------------------------

export type EngineForSale = {
  id: string;
  serialNumber: string;
  status: string;
  /** Costo del motor en ambas monedas (compra + extras); null si no tiene compra vigente. */
  costBoth: BothCurrencies | null;
};

export type PartForSale = {
  id: string;
  sku: string;
  stock: number;
  avgCostBobCents: number;
  avgCostUsdCents: number;
};

export type SaleLineInput =
  | { kind: "MOTOR"; engineId: string; unitPriceCents: number; warrantyDays?: number | null }
  | { kind: "REPUESTO"; sparePartId: string; quantity: number; unitPriceCents: number; warrantyDays?: number | null };

export type BuiltSaleLine = SaleLineInput & {
  quantity: number;
  subtotalCents: number;
  costBobCents: number;
  costUsdCents: number;
};

const STATUS_LABEL: Record<string, string> = {
  VENDIDO: "vendido",
  RESERVADO: "reservado",
  DESARMADO: "desarmado",
  BAJA: "dado de baja",
};

export function buildSale(
  input: { currency: Currency; rateE4: number; lines: SaleLineInput[] },
  inventory: { engines: EngineForSale[]; parts: PartForSale[] },
) {
  assertRate(input.rateE4);
  if (input.lines.length === 0) throw new OperationError("La venta debe tener al menos una línea.");

  const engines = new Map(inventory.engines.map((e) => [e.id, e]));
  const parts = new Map(inventory.parts.map((p) => [p.id, p]));
  const usedEngines = new Set<string>();
  const partQty = new Map<string, number>();

  const lines: BuiltSaleLine[] = input.lines.map((line) => {
    assertNonNegativeInt(line.unitPriceCents, "Precio unitario");

    if (line.kind === "MOTOR") {
      const engine = engines.get(line.engineId);
      if (!engine) throw new OperationError("El motor elegido no existe.");
      if (usedEngines.has(engine.id)) throw new OperationError(`El motor ${engine.serialNumber} está repetido en la venta.`);
      usedEngines.add(engine.id);
      if (engine.status !== "EN_STOCK") {
        throw new OperationError(
          `El motor ${engine.serialNumber} no está en stock (${STATUS_LABEL[engine.status] ?? engine.status}).`,
        );
      }
      if (!engine.costBoth) throw new OperationError(`El motor ${engine.serialNumber} no tiene una compra registrada.`);
      return {
        ...line,
        quantity: 1,
        subtotalCents: wrap(() => lineSubtotalCents(1, line.unitPriceCents)),
        costBobCents: engine.costBoth.bobCents,
        costUsdCents: engine.costBoth.usdCents,
      };
    }

    const part = parts.get(line.sparePartId);
    if (!part) throw new OperationError("El repuesto elegido no existe.");
    assertPositiveQty(line.quantity);
    const requested = (partQty.get(part.id) ?? 0) + line.quantity;
    if (requested > part.stock) {
      throw new OperationError(`Stock insuficiente de ${part.sku}: hay ${part.stock}, se piden ${requested}.`);
    }
    partQty.set(part.id, requested);
    return wrap(() => ({
      ...line,
      quantity: line.quantity,
      subtotalCents: lineSubtotalCents(line.quantity, line.unitPriceCents),
      costBobCents: lineSubtotalCents(line.quantity, part.avgCostBobCents),
      costUsdCents: lineSubtotalCents(line.quantity, part.avgCostUsdCents),
    }));
  });

  return { lines, totalCents: wrap(() => sumCents(lines.map((l) => l.subtotalCents))) };
}

/** Margen de una línea: venta (con el TC de la venta) − foto de costo, en cada moneda. */
export function lineMarginBoth(
  sale: { subtotalCents: number; currency: Currency; rateE4: number },
  cost: { costBobCents: number; costUsdCents: number },
): BothCurrencies {
  const s = toBothCurrencies({ cents: sale.subtotalCents, currency: sale.currency }, sale.rateE4);
  return { bobCents: s.bobCents - cost.costBobCents, usdCents: s.usdCents - cost.costUsdCents };
}

// ---------------------------------------------------------------------
//  Pagos y saldos
// ---------------------------------------------------------------------

/** Saldo pendiente en la moneda de la operación: total − pagos vigentes. */
export function balanceCents(totalCents: number, payments: { appliedCents: number; status: string }[]): number {
  return totalCents - sumCents(payments.filter((p) => p.status !== "ANULADA").map((p) => p.appliedCents));
}

/**
 * Cuánto descuenta un pago del saldo (en la moneda de la operación).
 * Un pago en otra moneda se convierte con el TC del pago. Se toleran 1 centavo
 * de redondeo al pagar todo el saldo en otra moneda.
 */
export function applyPayment(p: {
  balanceCents: number;
  opCurrency: Currency;
  payCurrency: Currency;
  amountCents: number;
  rateE4: number;
}): number {
  assertRate(p.rateE4);
  if (!Number.isSafeInteger(p.amountCents) || p.amountCents <= 0) throw new OperationError("El monto del pago debe ser mayor a 0.");
  const applied = wrap(() => convertCents(p.amountCents, p.payCurrency, p.opCurrency, p.rateE4));
  if (applied <= 0) throw new OperationError("El pago es demasiado chico.");
  if (applied > p.balanceCents) {
    if (p.payCurrency !== p.opCurrency && applied - p.balanceCents <= 1) return p.balanceCents;
    throw new OperationError("El pago supera el saldo pendiente.");
  }
  return applied;
}

/** Vencida: tiene fecha de vencimiento anterior a hoy (La Paz) y saldo pendiente. */
export function isOverdue(dueDate: Date | null, balance: number, today: string): boolean {
  return !!dueDate && balance > 0 && toLaPazDateString(dueDate) < today;
}

export type { OperationAmount };
