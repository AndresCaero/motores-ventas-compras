/**
 * Cotizaciones, reclamos de garantía y datos del negocio (con base de datos).
 * Las reglas puras están en `postventa.ts`.
 */
import { prisma } from "@/lib/db";
import { todayLaPaz, toLaPazDateString } from "@/lib/fechas";
import { rateToDecimalString, type Currency } from "@/lib/money/money";
import { buildQuote, warrantyStatus } from "./postventa";
import { OperationError } from "./rules";

// ---------------------------------------------------------------------
//  Datos del negocio
// ---------------------------------------------------------------------

export async function getSettings() {
  return prisma.businessSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

export type SettingsInput = {
  name: string;
  nit?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  quoteValidityDays: number;
  defaultWarrantyDays: number;
  quoteFooter?: string | null;
};

export async function updateSettings(input: SettingsInput) {
  const data = {
    name: input.name.trim(),
    nit: input.nit?.trim() || null,
    phone: input.phone?.trim() || null,
    address: input.address?.trim() || null,
    city: input.city?.trim() || null,
    quoteValidityDays: input.quoteValidityDays,
    defaultWarrantyDays: input.defaultWarrantyDays,
    quoteFooter: input.quoteFooter?.trim() || null,
  };
  return prisma.businessSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
}

// ---------------------------------------------------------------------
//  Cotizaciones
// ---------------------------------------------------------------------

export type QuoteLine =
  | { kind: "MOTOR"; engineId: string; unitPriceCents: number; warrantyDays?: number | null }
  | { kind: "REPUESTO"; sparePartId: string; quantity: number; unitPriceCents: number; warrantyDays?: number | null };

export type CreateQuoteInput = {
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  date: Date;
  validUntil: Date;
  currency: Currency;
  rateE4: number;
  notes?: string | null;
  lines: QuoteLine[];
};

export async function createQuote(input: CreateQuoteInput, userId: string) {
  if (toLaPazDateString(input.validUntil) < toLaPazDateString(input.date)) {
    throw new OperationError("La cotización no puede vencer antes de su fecha.");
  }
  const built = buildQuote({
    currency: input.currency,
    rateE4: input.rateE4,
    lines: input.lines.map((l) => ({ ...l, quantity: l.kind === "MOTOR" ? 1 : l.quantity })),
  });

  // Cliente: registrado (se copian nombre y teléfono) o prospecto con nombre.
  let customerName = input.customerName?.trim() ?? "";
  let customerPhone = input.customerPhone?.trim() || null;
  if (input.customerId) {
    const c = await prisma.customer.findUnique({ where: { id: input.customerId } });
    if (!c) throw new OperationError("El cliente no existe.");
    customerName = c.name;
    customerPhone = customerPhone ?? c.phone;
  }
  if (!customerName) throw new OperationError("Elija un cliente o escriba el nombre de a quién se cotiza.");

  const engineIds = input.lines.flatMap((l) => (l.kind === "MOTOR" ? [l.engineId] : []));
  const partIds = input.lines.flatMap((l) => (l.kind === "REPUESTO" ? [l.sparePartId] : []));
  const [engines, parts] = await Promise.all([
    prisma.engine.findMany({ where: { id: { in: engineIds } } }),
    prisma.sparePart.findMany({ where: { id: { in: partIds } } }),
  ]);
  const engineById = new Map(engines.map((e) => [e.id, e]));
  const partById = new Map(parts.map((p) => [p.id, p]));
  if (new Set(engineIds).size !== engineIds.length) throw new OperationError("Hay un motor repetido en la cotización.");

  const items = built.lines.map((l) => {
    if (l.kind === "MOTOR") {
      const e = engineById.get(l.engineId);
      if (!e) throw new OperationError("Uno de los motores no existe.");
      if (e.status !== "EN_STOCK") throw new OperationError(`El motor ${e.serialNumber} ya no está en stock.`);
      return {
        engineId: e.id,
        description: `Motor ${e.brand} ${e.code} (${e.model}${e.year ? `, ${e.year}` : ""}), n.º ${e.serialNumber}`,
        quantity: 1,
        unitPriceCents: l.unitPriceCents,
        subtotalCents: l.subtotalCents,
        warrantyDays: l.warrantyDays && l.warrantyDays > 0 ? l.warrantyDays : null,
      };
    }
    const p = partById.get(l.sparePartId);
    if (!p) throw new OperationError("Uno de los repuestos no existe.");
    return {
      sparePartId: p.id,
      description: `${p.name} (${p.sku})`,
      quantity: l.quantity,
      unitPriceCents: l.unitPriceCents,
      subtotalCents: l.subtotalCents,
      warrantyDays: l.warrantyDays && l.warrantyDays > 0 ? l.warrantyDays : null,
    };
  });

  return prisma.quote.create({
    data: {
      date: input.date,
      validUntil: input.validUntil,
      customerId: input.customerId || null,
      customerName,
      customerPhone,
      currency: input.currency,
      exchangeRate: rateToDecimalString(input.rateE4),
      totalCents: built.totalCents,
      notes: input.notes?.trim() || null,
      createdById: userId,
      items: { create: items },
    },
    select: { id: true, number: true },
  });
}

export async function annulQuote(quoteId: string) {
  const { count } = await prisma.quote.updateMany({ where: { id: quoteId, status: "VIGENTE" }, data: { status: "ANULADA" } });
  if (count === 0) throw new OperationError("La cotización no existe o ya no está vigente.");
}

// ---------------------------------------------------------------------
//  Reclamos de garantía
// ---------------------------------------------------------------------

export async function registerClaim(saleItemId: string, input: { date: Date; description: string }, userId: string) {
  const description = input.description.trim();
  if (description.length < 5) throw new OperationError("Describa el reclamo (al menos 5 letras).");
  const item = await prisma.saleItem.findUnique({ where: { id: saleItemId }, include: { sale: true } });
  if (!item) throw new OperationError("La línea de venta no existe.");
  if (item.sale.status === "ANULADA") throw new OperationError("La venta está anulada: no tiene garantía.");
  const g = warrantyStatus(item.sale.date, item.warrantyDays, toLaPazDateString(input.date));
  if (!g) throw new OperationError("Este artículo se vendió sin garantía.");
  if (!g.vigente) throw new OperationError(`La garantía venció el ${g.vence.split("-").reverse().join("/")}.`);
  return prisma.warrantyClaim.create({
    data: { saleItemId: item.id, date: input.date, description, createdById: userId },
    select: { id: true },
  });
}

export async function resolveClaim(claimId: string, resolution: string) {
  const text = resolution.trim();
  if (text.length < 3) throw new OperationError("Escriba cómo se resolvió.");
  const { count } = await prisma.warrantyClaim.updateMany({
    where: { id: claimId, status: "ABIERTO" },
    data: { status: "RESUELTO", resolution: text, resolvedAt: new Date() },
  });
  if (count === 0) throw new OperationError("El reclamo no existe o ya está resuelto.");
}

export { todayLaPaz };
