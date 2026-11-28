/**
 * Reglas de negocio de compras y ventas (puras, sin base de datos).
 *
 * - Costo de un motor: el de su compra, convertido con el TC de esa compra.
 * - Costo de un repuesto: promedio ponderado móvil, llevado en Bs y en USD
 *   por separado (cada compra convertida con su propio TC).
 * - Cada línea de venta guarda una "foto" de su costo en Bs y USD: el margen
 *   histórico no cambia aunque después cambie el promedio.
 */
import {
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

// ---------------------------------------------------------------------
//  Costo promedio
// ---------------------------------------------------------------------

/** Nuevo promedio después de ingresar `qty` unidades a `unitCents`. */
export function movingAverageCost(stock: number, avgCents: number, qty: number, unitCents: number): number {
  assertNonNegativeInt(stock, "Stock");
  assertNonNegativeInt(avgCents, "Costo promedio");
  assertNonNegativeInt(unitCents, "Costo unitario");
  assertPositiveQty(qty);
  if (stock === 0) return unitCents;
  const total = BigInt(stock) * BigInt(avgCents) + BigInt(qty) * BigInt(unitCents);
  return Number(divRoundHalfEven(total, BigInt(stock + qty)));
}

/**
 * Promedio después de sacar `qty` unidades que habían entrado a `unitCents`
 * (anulación de una compra). Si no queda stock, conserva el último promedio.
 */
export function removeFromAverage(stock: number, avgCents: number, qty: number, unitCents: number): number {
  assertNonNegativeInt(stock, "Stock");
  assertNonNegativeInt(avgCents, "Costo promedio");
  assertNonNegativeInt(unitCents, "Costo unitario");
  assertPositiveQty(qty);
  if (qty > stock) throw new OperationError("No hay stock suficiente para revertir esa compra.");
  const remaining = stock - qty;
  if (remaining === 0) return avgCents;
  const total = BigInt(stock) * BigInt(avgCents) - BigInt(qty) * BigInt(unitCents);
  if (total <= 0n) return 0;
  return Number(divRoundHalfEven(total, BigInt(remaining)));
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
  /** Costo unitario en ambas monedas con el TC de la compra (para el promedio). */
  unitCost: BothCurrencies;
};

export function buildPurchase<L extends PurchaseLineInput>(input: { currency: Currency; rateE4: number; lines: L[] }) {
  assertRate(input.rateE4);
  if (input.lines.length === 0) throw new OperationError("La compra debe tener al menos una línea.");

  const serials = new Set<string>();
  const lines: BuiltPurchaseLine<L>[] = input.lines.map((line) => {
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
    return wrap(() => ({
      ...line,
      quantity,
      subtotalCents: lineSubtotalCents(quantity, line.unitCostCents),
      unitCost: toBothCurrencies({ cents: line.unitCostCents, currency: input.currency }, input.rateE4),
    }));
  });

  return { lines, totalCents: wrap(() => sumCents(lines.map((l) => l.subtotalCents))) };
}

// ---------------------------------------------------------------------
//  Ventas
// ---------------------------------------------------------------------

export type EngineForSale = {
  id: string;
  serialNumber: string;
  status: string;
  /** Costo de su compra (monto de la línea, moneda y TC de esa compra); null si no tiene compra. */
  cost: OperationAmount | null;
};

export type PartForSale = {
  id: string;
  sku: string;
  stock: number;
  avgCostBobCents: number;
  avgCostUsdCents: number;
};

export type SaleLineInput =
  | { kind: "MOTOR"; engineId: string; unitPriceCents: number }
  | { kind: "REPUESTO"; sparePartId: string; quantity: number; unitPriceCents: number };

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
      const cost = engine.cost;
      if (!cost) throw new OperationError(`El motor ${engine.serialNumber} no tiene una compra registrada.`);
      const costBoth = wrap(() => toBothCurrencies(cost, cost.rateE4));
      return {
        ...line,
        quantity: 1,
        subtotalCents: wrap(() => lineSubtotalCents(1, line.unitPriceCents)),
        costBobCents: costBoth.bobCents,
        costUsdCents: costBoth.usdCents,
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
