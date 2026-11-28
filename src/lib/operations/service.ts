/**
 * Servicio de compras, ventas, pagos y anulaciones: cada operación es una sola
 * transacción. Las filas que se tocan (motores, repuestos, la operación al
 * pagar) se bloquean con `SELECT … FOR UPDATE` antes de leerlas: dos ventas
 * simultáneas no pueden vender el mismo motor, dejar el stock o el costo
 * promedio mal calculados, ni dos pagos superar el saldo.
 *
 * Sin `server-only` a propósito: el seed también lo usa.
 */
import { Prisma } from "@/generated/prisma/client";
import type { EngineCondition, ExtraCostType, FuelType, PaymentMethod, PaymentTerms } from "@/generated/prisma/enums";
import { prisma, type Tx } from "@/lib/db";
import { toLaPazDateString } from "@/lib/fechas";
import { parseRate, rateToDecimalString, toBothCurrencies, type Currency } from "@/lib/money/money";
import {
  applyPayment,
  averageAfterAdding,
  averageAfterRemoving,
  balanceCents,
  buildPurchase,
  buildSale,
  engineCostBoth,
  OperationError,
  type SaleLineInput,
} from "./rules";

const TX_OPTIONS = { timeout: 20_000, maxWait: 10_000 };

// ---------------------------------------------------------------------
//  Tipos de entrada (ya validados por zod en las acciones)
// ---------------------------------------------------------------------

export type NewEngineData = {
  serialNumber: string;
  code: string;
  brand: string;
  model: string;
  displacementCc?: number | null;
  fuel: FuelType;
  year?: number | null;
  compatibleVehicles?: string | null;
  condition: EngineCondition;
  notes?: string | null;
};

export type NewPartData = {
  sku: string;
  name: string;
  brand?: string | null;
  compatibleWith?: string | null;
  minStock?: number;
};

export type PurchaseLine =
  | { kind: "MOTOR"; unitCostCents: number; engine: NewEngineData }
  | { kind: "REPUESTO"; quantity: number; unitCostCents: number; sparePartId?: string | null; newPart?: NewPartData | null };

export type ExtraCostData = {
  type: ExtraCostType;
  description?: string | null;
  currency: Currency;
  rateE4: number;
  amountCents: number;
};

/** Condición de pago: de contado se paga todo al registrar; a crédito, el anticipo (opcional). */
export type TermsInput = {
  terms?: PaymentTerms;
  dueDate?: Date | null;
  /** Anticipo en la moneda de la operación (solo a crédito). */
  downPaymentCents?: number | null;
  paymentMethod?: PaymentMethod;
};

export type RegisterPurchaseInput = TermsInput & {
  supplierId: string;
  date: Date;
  currency: Currency;
  rateE4: number;
  notes?: string | null;
  lines: PurchaseLine[];
  extras?: ExtraCostData[];
};

export type NewCustomerData = { name: string; ciNit?: string | null; phone?: string | null; city?: string | null };

export type RegisterSaleInput = TermsInput & {
  customerId?: string | null;
  newCustomer?: NewCustomerData | null;
  date: Date;
  currency: Currency;
  rateE4: number;
  paymentMethod: PaymentMethod;
  notes?: string | null;
  lines: SaleLineInput[];
  /** Cotización que se convierte en esta venta (queda CONVERTIDA). */
  quoteId?: string | null;
};

export type PaymentInput = {
  date: Date;
  currency: Currency;
  rateE4: number;
  amountCents: number;
  method: PaymentMethod;
  notes?: string | null;
};

// ---------------------------------------------------------------------
//  Utilidades
// ---------------------------------------------------------------------

const normalizeSerial = (s: string) => s.trim().toUpperCase();
const normalizeSku = (s: string) => s.trim().toUpperCase();
const unique = <T,>(xs: T[]) => [...new Set(xs)];

async function lockParts(tx: Tx, ids: string[]) {
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM "SparePart" WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`;
}

async function lockEngines(tx: Tx, ids: string[]) {
  if (ids.length === 0) return;
  await tx.$queryRaw`SELECT id FROM "Engine" WHERE id IN (${Prisma.join(ids)}) FOR UPDATE`;
}

/** Pagos iniciales según la condición: de contado, el total; a crédito, el anticipo si hay. */
function initialPayment(input: TermsInput & { date: Date; currency: Currency; rateE4: number }, totalCents: number) {
  const terms = input.terms ?? "CONTADO";
  if (terms === "CONTADO") {
    return totalCents > 0 ? { amountCents: totalCents } : null;
  }
  // Se comparan días de La Paz, no instantes: vencer el mismo día de la operación es válido.
  if (input.dueDate && toLaPazDateString(input.dueDate) < toLaPazDateString(input.date)) {
    throw new OperationError("El vencimiento no puede ser anterior a la fecha de la operación.");
  }
  const down = input.downPaymentCents ?? 0;
  if (down < 0 || !Number.isSafeInteger(down)) throw new OperationError("Anticipo inválido.");
  if (down > totalCents) throw new OperationError("El anticipo no puede ser mayor que el total.");
  if (down === totalCents) throw new OperationError("Si se paga todo, registre la operación de contado.");
  return down > 0 ? { amountCents: down } : null;
}

// ---------------------------------------------------------------------
//  Compras
// ---------------------------------------------------------------------

export async function registerPurchase(input: RegisterPurchaseInput, userId: string) {
  const built = buildPurchase({
    currency: input.currency,
    rateE4: input.rateE4,
    lines: input.lines.map((l) =>
      l.kind === "MOTOR"
        ? { ...l, serialNumber: l.engine.serialNumber }
        : { ...l, sparePartKey: l.sparePartId ?? `nuevo:${normalizeSku(l.newPart?.sku ?? "")}` },
    ),
    extras: (input.extras ?? []).map((x) => ({ cents: x.amountCents, currency: x.currency, rateE4: x.rateE4 })),
  });
  const pay = initialPayment(input, built.totalCents);

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: input.supplierId } });
    if (!supplier || !supplier.active) throw new OperationError("El proveedor no existe o está inactivo.");

    // Motores: el número de motor no puede existir.
    const serials = built.lines.flatMap((l) => (l.kind === "MOTOR" ? [normalizeSerial(l.engine.serialNumber)] : []));
    if (serials.length > 0) {
      const existing = await tx.engine.findFirst({ where: { serialNumber: { in: serials } }, select: { serialNumber: true } });
      if (existing) throw new OperationError(`Ya existe un motor con el número ${existing.serialNumber}.`);
    }

    // Repuestos nuevos: se crean con stock 0 y luego entran por la compra.
    const newPartIds = new Map<string, string>();
    for (const l of built.lines) {
      if (l.kind !== "REPUESTO" || l.sparePartId) continue;
      if (!l.newPart?.sku.trim() || !l.newPart.name.trim()) {
        throw new OperationError("Cada repuesto nuevo necesita código y nombre.");
      }
      const sku = normalizeSku(l.newPart.sku);
      if (newPartIds.has(sku)) continue;
      if (await tx.sparePart.findUnique({ where: { sku }, select: { id: true } })) {
        throw new OperationError(`Ya existe un repuesto con el código ${sku}: elíjalo de la lista.`);
      }
      const part = await tx.sparePart.create({
        data: {
          sku,
          name: l.newPart.name.trim(),
          brand: l.newPart.brand?.trim() || null,
          compatibleWith: l.newPart.compatibleWith?.trim() || null,
          minStock: l.newPart.minStock ?? 0,
        },
      });
      newPartIds.set(sku, part.id);
    }
    const partIdOf = (l: Extract<PurchaseLine, { kind: "REPUESTO" }>) =>
      l.sparePartId ?? newPartIds.get(normalizeSku(l.newPart!.sku))!;

    const partIds = unique(built.lines.flatMap((l) => (l.kind === "REPUESTO" ? [partIdOf(l)] : [])));
    await lockParts(tx, partIds);
    const parts = new Map((await tx.sparePart.findMany({ where: { id: { in: partIds } } })).map((p) => [p.id, { ...p }]));
    for (const id of partIds) {
      const p = parts.get(id);
      if (!p) throw new OperationError("Uno de los repuestos elegidos no existe.");
      if (!p.active) throw new OperationError(`El repuesto ${p.sku} está inactivo.`);
    }

    const items: Prisma.PurchaseItemCreateWithoutPurchaseInput[] = [];
    for (const l of built.lines) {
      const extras = { extraBobCents: l.extra.bobCents, extraUsdCents: l.extra.usdCents };
      if (l.kind === "MOTOR") {
        const e = l.engine;
        const engine = await tx.engine.create({
          data: {
            serialNumber: normalizeSerial(e.serialNumber),
            code: e.code.trim(),
            brand: e.brand.trim(),
            model: e.model.trim(),
            displacementCc: e.displacementCc ?? null,
            fuel: e.fuel,
            year: e.year ?? null,
            compatibleVehicles: e.compatibleVehicles?.trim() || null,
            condition: e.condition,
            notes: e.notes?.trim() || null,
          },
        });
        items.push({ engine: { connect: { id: engine.id } }, quantity: 1, unitCostCents: l.unitCostCents, subtotalCents: l.subtotalCents, ...extras });
      } else {
        const part = parts.get(partIdOf(l))!;
        // El costo que entra al promedio incluye la parte de flete, aduana, etc.
        part.avgCostBobCents = averageAfterAdding(part.stock, part.avgCostBobCents, l.quantity, l.landed.bobCents);
        part.avgCostUsdCents = averageAfterAdding(part.stock, part.avgCostUsdCents, l.quantity, l.landed.usdCents);
        part.stock += l.quantity;
        items.push({
          sparePart: { connect: { id: part.id } },
          quantity: l.quantity,
          unitCostCents: l.unitCostCents,
          subtotalCents: l.subtotalCents,
          ...extras,
        });
      }
    }

    for (const p of parts.values()) {
      await tx.sparePart.update({
        where: { id: p.id },
        data: { stock: p.stock, avgCostBobCents: p.avgCostBobCents, avgCostUsdCents: p.avgCostUsdCents },
      });
    }

    const rate = rateToDecimalString(input.rateE4);
    return tx.purchase.create({
      data: {
        date: input.date,
        supplierId: supplier.id,
        currency: input.currency,
        exchangeRate: rate,
        totalCents: built.totalCents,
        notes: input.notes?.trim() || null,
        terms: input.terms ?? "CONTADO",
        dueDate: input.terms === "CREDITO" ? (input.dueDate ?? null) : null,
        createdById: userId,
        items: { create: items },
        extraCosts: {
          create: (input.extras ?? []).map((x) => ({
            type: x.type,
            description: x.description?.trim() || null,
            currency: x.currency,
            exchangeRate: rateToDecimalString(x.rateE4),
            amountCents: x.amountCents,
          })),
        },
        payments: pay
          ? {
              create: {
                date: input.date,
                currency: input.currency,
                exchangeRate: rate,
                amountCents: pay.amountCents,
                appliedCents: pay.amountCents,
                method: input.paymentMethod ?? "EFECTIVO",
                notes: input.terms === "CREDITO" ? "Anticipo" : null,
                createdById: userId,
              },
            }
          : undefined,
      },
      select: { id: true, number: true },
    });
  }, TX_OPTIONS);
}

/**
 * Anula una compra. El costo promedio de sus repuestos se recalcula sacando
 * esas unidades a su costo (con extras): si entre medio hubo otras compras o
 * ventas del mismo repuesto, el resultado es una aproximación.
 */
export async function annulPurchase(purchaseId: string, reason: string, userId: string) {
  if (!reason.trim()) throw new OperationError("Escriba el motivo de la anulación.");
  return prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.findUnique({ where: { id: purchaseId }, include: { items: true } });
    if (!purchase) throw new OperationError("La compra no existe.");
    if (purchase.status === "ANULADA") throw new OperationError("La compra ya está anulada.");
    const rateE4 = parseRate(purchase.exchangeRate);

    const engineIds = purchase.items.flatMap((i) => (i.engineId ? [i.engineId] : []));
    const partIds = unique(purchase.items.flatMap((i) => (i.sparePartId ? [i.sparePartId] : [])));
    await lockEngines(tx, engineIds);
    await lockParts(tx, partIds);

    const engines = await tx.engine.findMany({ where: { id: { in: engineIds } } });
    for (const e of engines) {
      if (e.status !== "EN_STOCK") {
        throw new OperationError(`El motor ${e.serialNumber} ya no está en stock: anule primero su venta.`);
      }
    }
    const parts = new Map((await tx.sparePart.findMany({ where: { id: { in: partIds } } })).map((p) => [p.id, { ...p }]));
    for (const item of purchase.items) {
      if (!item.sparePartId) continue;
      const p = parts.get(item.sparePartId)!;
      if (p.stock < item.quantity) {
        throw new OperationError(`No se puede anular: del repuesto ${p.sku} quedan ${p.stock} y la compra ingresó ${item.quantity}.`);
      }
      const landed = engineCostBoth({ ...item, currency: purchase.currency, rateE4 });
      p.avgCostBobCents = averageAfterRemoving(p.stock, p.avgCostBobCents, item.quantity, landed.bobCents);
      p.avgCostUsdCents = averageAfterRemoving(p.stock, p.avgCostUsdCents, item.quantity, landed.usdCents);
      p.stock -= item.quantity;
    }

    // El motor queda de baja y su número se libera para volver a cargar la compra corregida.
    for (const e of engines) {
      await tx.engine.update({
        where: { id: e.id },
        data: { status: "BAJA", serialNumber: `${e.serialNumber} (anulado C-${purchase.number})` },
      });
    }
    for (const p of parts.values()) {
      await tx.sparePart.update({
        where: { id: p.id },
        data: { stock: p.stock, avgCostBobCents: p.avgCostBobCents, avgCostUsdCents: p.avgCostUsdCents },
      });
    }
    return tx.purchase.update({
      where: { id: purchase.id },
      data: { status: "ANULADA", annulledAt: new Date(), annulReason: reason.trim(), annulledById: userId },
      select: { id: true, number: true },
    });
  }, TX_OPTIONS);
}

// ---------------------------------------------------------------------
//  Ventas
// ---------------------------------------------------------------------

async function resolveCustomer(tx: Tx, input: RegisterSaleInput) {
  if (input.customerId) {
    const c = await tx.customer.findUnique({ where: { id: input.customerId } });
    if (!c || !c.active) throw new OperationError("El cliente no existe o está inactivo.");
    return c.id;
  }
  const n = input.newCustomer;
  if (!n?.name.trim()) throw new OperationError("Elija un cliente o escriba el nombre del cliente nuevo.");
  const ciNit = n.ciNit?.trim() || null;
  if (ciNit) {
    const existing = await tx.customer.findUnique({ where: { ciNit } });
    if (existing) return existing.id; // ya estaba registrado con ese CI/NIT
  }
  const created = await tx.customer.create({
    data: { name: n.name.trim(), ciNit, phone: n.phone?.trim() || null, city: n.city?.trim() || null },
  });
  return created.id;
}

export async function registerSale(input: RegisterSaleInput, userId: string) {
  return prisma.$transaction(async (tx) => {
    const customerId = await resolveCustomer(tx, input);

    const engineIds = unique(input.lines.flatMap((l) => (l.kind === "MOTOR" ? [l.engineId] : [])));
    const partIds = unique(input.lines.flatMap((l) => (l.kind === "REPUESTO" ? [l.sparePartId] : [])));
    await lockEngines(tx, engineIds);
    await lockParts(tx, partIds);

    const [engines, parts] = await Promise.all([
      tx.engine.findMany({
        where: { id: { in: engineIds } },
        include: { purchaseItem: { include: { purchase: { select: { currency: true, exchangeRate: true, status: true, date: true } } } } },
      }),
      tx.sparePart.findMany({ where: { id: { in: partIds }, active: true } }),
    ]);

    for (const e of engines) {
      if (e.purchaseItem && e.purchaseItem.purchase.date > input.date) {
        throw new OperationError(`El motor ${e.serialNumber} se compró después de la fecha de esta venta.`);
      }
    }

    const built = buildSale(
      { currency: input.currency, rateE4: input.rateE4, lines: input.lines },
      {
        engines: engines.map((e) => ({
          id: e.id,
          serialNumber: e.serialNumber,
          status: e.status,
          costBoth:
            e.purchaseItem && e.purchaseItem.purchase.status === "REGISTRADA"
              ? engineCostBoth({
                  ...e.purchaseItem,
                  currency: e.purchaseItem.purchase.currency,
                  rateE4: parseRate(e.purchaseItem.purchase.exchangeRate),
                })
              : null,
        })),
        parts,
      },
    );
    const pay = initialPayment(input, built.totalCents);
    const rate = rateToDecimalString(input.rateE4);

    const sale = await tx.sale.create({
      data: {
        date: input.date,
        customerId,
        currency: input.currency,
        exchangeRate: rate,
        totalCents: built.totalCents,
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() || null,
        terms: input.terms ?? "CONTADO",
        dueDate: input.terms === "CREDITO" ? (input.dueDate ?? null) : null,
        createdById: userId,
        items: {
          create: built.lines.map((l) => ({
            engineId: l.kind === "MOTOR" ? l.engineId : null,
            sparePartId: l.kind === "REPUESTO" ? l.sparePartId : null,
            quantity: l.quantity,
            unitPriceCents: l.unitPriceCents,
            subtotalCents: l.subtotalCents,
            costBobCents: l.costBobCents,
            costUsdCents: l.costUsdCents,
            warrantyDays: l.warrantyDays && l.warrantyDays > 0 ? l.warrantyDays : null,
          })),
        },
        payments: pay
          ? {
              create: {
                date: input.date,
                currency: input.currency,
                exchangeRate: rate,
                amountCents: pay.amountCents,
                appliedCents: pay.amountCents,
                method: input.paymentMethod,
                notes: input.terms === "CREDITO" ? "Anticipo" : null,
                createdById: userId,
              },
            }
          : undefined,
      },
      select: { id: true, number: true },
    });

    for (const l of built.lines) {
      if (l.kind === "MOTOR") {
        // Guardia extra además del bloqueo: solo pasa de EN_STOCK a VENDIDO.
        const { count } = await tx.engine.updateMany({ where: { id: l.engineId, status: "EN_STOCK" }, data: { status: "VENDIDO" } });
        if (count === 0) throw new OperationError("Uno de los motores se vendió mientras registraba la venta.");
      } else {
        const { count } = await tx.sparePart.updateMany({
          where: { id: l.sparePartId, stock: { gte: l.quantity } },
          data: { stock: { decrement: l.quantity } },
        });
        if (count === 0) throw new OperationError("El stock de un repuesto cambió mientras registraba la venta.");
      }
    }

    if (input.quoteId) {
      const { count } = await tx.quote.updateMany({
        where: { id: input.quoteId, status: "VIGENTE" },
        data: { status: "CONVERTIDA", saleId: sale.id },
      });
      if (count === 0) throw new OperationError("La cotización ya no está vigente (se convirtió o se anuló).");
    }
    return sale;
  }, TX_OPTIONS);
}

export async function annulSale(saleId: string, reason: string, userId: string) {
  if (!reason.trim()) throw new OperationError("Escriba el motivo de la anulación.");
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({ where: { id: saleId }, include: { items: true } });
    if (!sale) throw new OperationError("La venta no existe.");
    if (sale.status === "ANULADA") throw new OperationError("La venta ya está anulada.");

    const engineIds = sale.items.flatMap((i) => (i.engineId ? [i.engineId] : []));
    const partIds = unique(sale.items.flatMap((i) => (i.sparePartId ? [i.sparePartId] : [])));
    await lockEngines(tx, engineIds);
    await lockParts(tx, partIds);

    for (const id of engineIds) {
      const { count } = await tx.engine.updateMany({ where: { id, status: "VENDIDO" }, data: { status: "EN_STOCK" } });
      if (count === 0) throw new OperationError("Un motor de esta venta ya no figura como vendido; revise el inventario.");
    }

    // Los repuestos vuelven al stock con el mismo costo con que salieron.
    const parts = new Map((await tx.sparePart.findMany({ where: { id: { in: partIds } } })).map((p) => [p.id, { ...p }]));
    for (const item of sale.items) {
      if (!item.sparePartId) continue;
      const p = parts.get(item.sparePartId)!;
      p.avgCostBobCents = averageAfterAdding(p.stock, p.avgCostBobCents, item.quantity, item.costBobCents);
      p.avgCostUsdCents = averageAfterAdding(p.stock, p.avgCostUsdCents, item.quantity, item.costUsdCents);
      p.stock += item.quantity;
    }
    for (const p of parts.values()) {
      await tx.sparePart.update({
        where: { id: p.id },
        data: { stock: p.stock, avgCostBobCents: p.avgCostBobCents, avgCostUsdCents: p.avgCostUsdCents },
      });
    }

    return tx.sale.update({
      where: { id: sale.id },
      data: { status: "ANULADA", annulledAt: new Date(), annulReason: reason.trim(), annulledById: userId },
      select: { id: true, number: true },
    });
  }, TX_OPTIONS);
}

// ---------------------------------------------------------------------
//  Pagos (cobros de ventas y pagos de compras)
// ---------------------------------------------------------------------

export type PaymentKind = "VENTA" | "COMPRA";

/** Registra un pago y lo aplica al saldo, en la moneda de la operación. */
export async function registerPayment(kind: PaymentKind, operationId: string, input: PaymentInput, userId: string) {
  return prisma.$transaction(async (tx) => {
    if (kind === "VENTA") await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${operationId} FOR UPDATE`;
    else await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${operationId} FOR UPDATE`;

    const op =
      kind === "VENTA"
        ? await tx.sale.findUnique({ where: { id: operationId }, include: { payments: true } })
        : await tx.purchase.findUnique({ where: { id: operationId }, include: { payments: true } });
    if (!op) throw new OperationError(kind === "VENTA" ? "La venta no existe." : "La compra no existe.");
    if (op.status === "ANULADA") throw new OperationError("No se pueden registrar pagos en una operación anulada.");
    if (toLaPazDateString(input.date) < toLaPazDateString(op.date)) {
      throw new OperationError("El pago no puede ser anterior a la operación.");
    }

    const saldo = balanceCents(op.totalCents, op.payments);
    if (saldo <= 0) throw new OperationError("Esta operación ya está pagada.");
    const appliedCents = applyPayment({
      balanceCents: saldo,
      opCurrency: op.currency,
      payCurrency: input.currency,
      amountCents: input.amountCents,
      rateE4: input.rateE4,
    });

    const data = {
      date: input.date,
      currency: input.currency,
      exchangeRate: rateToDecimalString(input.rateE4),
      amountCents: input.amountCents,
      appliedCents,
      method: input.method,
      notes: input.notes?.trim() || null,
      createdById: userId,
    };
    const payment =
      kind === "VENTA"
        ? await tx.salePayment.create({ data: { ...data, saleId: op.id }, select: { id: true } })
        : await tx.purchasePayment.create({ data: { ...data, purchaseId: op.id }, select: { id: true } });
    return { id: payment.id, appliedCents, saldoCents: saldo - appliedCents };
  }, TX_OPTIONS);
}

export async function annulPayment(kind: PaymentKind, paymentId: string, reason: string) {
  if (!reason.trim()) throw new OperationError("Escriba el motivo de la anulación.");
  const data = { status: "ANULADA" as const, annulledAt: new Date(), annulReason: reason.trim() };
  const { count } =
    kind === "VENTA"
      ? await prisma.salePayment.updateMany({ where: { id: paymentId, status: "REGISTRADA" }, data })
      : await prisma.purchasePayment.updateMany({ where: { id: paymentId, status: "REGISTRADA" }, data });
  if (count === 0) throw new OperationError("El pago no existe o ya está anulado.");
}

// ---------------------------------------------------------------------
//  Sugerencias
// ---------------------------------------------------------------------

/** El tipo de cambio de la última operación registrada (para sugerirlo en los formularios). */
export async function lastExchangeRate(): Promise<number | null> {
  const [p, s] = await Promise.all([
    prisma.purchase.findFirst({ where: { status: "REGISTRADA" }, orderBy: { createdAt: "desc" }, select: { exchangeRate: true, createdAt: true } }),
    prisma.sale.findFirst({ where: { status: "REGISTRADA" }, orderBy: { createdAt: "desc" }, select: { exchangeRate: true, createdAt: true } }),
  ]);
  const latest = [p, s].filter((x) => x !== null).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return latest ? parseRate(latest.exchangeRate) : null;
}

export { toBothCurrencies };
