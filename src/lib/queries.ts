import "server-only";
import { prisma } from "@/lib/db";
import { dayRange, lastMonths, monthBounds, todayLaPaz } from "@/lib/fechas";
import { parseRate, sumCents, toBothCurrencies } from "@/lib/money/money";
import { balanceCents, engineCostBoth } from "@/lib/operations/rules";
import { lastExchangeRate } from "@/lib/operations/service";
import { buildBalances, type BalanceInput } from "@/lib/reports/balances";
import { buildReport, type PurchaseInput, type SaleInput } from "@/lib/reports/build";
import { monthlySeries, stockValuation } from "@/lib/dashboard";

// ---------------------------------------------------------------------
//  Formularios
// ---------------------------------------------------------------------

export async function purchaseFormOptions() {
  const [suppliers, parts, lastRate] = await Promise.all([
    prisma.supplier.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.sparePart.findMany({ where: { active: true }, select: { id: true, sku: true, name: true, stock: true }, orderBy: { sku: "asc" } }),
    lastExchangeRate(),
  ]);
  return { suppliers, parts, lastRate };
}

export async function saleFormOptions() {
  const [customers, engines, parts, lastRate] = await Promise.all([
    prisma.customer.findMany({ where: { active: true }, select: { id: true, name: true, ciNit: true }, orderBy: { name: "asc" } }),
    prisma.engine.findMany({
      where: { status: "EN_STOCK" },
      select: { id: true, serialNumber: true, code: true, brand: true, model: true, year: true },
      orderBy: [{ brand: "asc" }, { code: "asc" }],
    }),
    prisma.sparePart.findMany({
      where: { active: true, stock: { gt: 0 } },
      select: { id: true, sku: true, name: true, stock: true },
      orderBy: { sku: "asc" },
    }),
    lastExchangeRate(),
  ]);
  return { customers, engines, parts, lastRate };
}

// ---------------------------------------------------------------------
//  Listas y detalle
// ---------------------------------------------------------------------

const paymentsSummary = { select: { appliedCents: true, status: true } } as const;

export async function listPurchases(desde: string, hasta: string) {
  const rows = await prisma.purchase.findMany({
    where: { date: dayRange(desde, hasta) },
    include: { supplier: { select: { name: true } }, _count: { select: { items: true } }, payments: paymentsSummary },
    orderBy: [{ date: "desc" }, { number: "desc" }],
  });
  return rows.map((p) => {
    const rateE4 = parseRate(p.exchangeRate);
    return {
      ...p,
      rateE4,
      both: toBothCurrencies({ cents: p.totalCents, currency: p.currency }, rateE4),
      saldoCents: balanceCents(p.totalCents, p.payments),
    };
  });
}

export async function listSales(desde: string, hasta: string) {
  const rows = await prisma.sale.findMany({
    where: { date: dayRange(desde, hasta) },
    include: { customer: { select: { name: true } }, _count: { select: { items: true } }, payments: paymentsSummary },
    orderBy: [{ date: "desc" }, { number: "desc" }],
  });
  return rows.map((s) => {
    const rateE4 = parseRate(s.exchangeRate);
    return {
      ...s,
      rateE4,
      both: toBothCurrencies({ cents: s.totalCents, currency: s.currency }, rateE4),
      saldoCents: balanceCents(s.totalCents, s.payments),
    };
  });
}

const paymentsDetail = () => ({
  include: { createdBy: { select: { name: true } } },
  orderBy: [{ date: "asc" as const }, { createdAt: "asc" as const }],
});

export async function getPurchase(id: string) {
  const p = await prisma.purchase.findUnique({
    where: { id },
    include: {
      supplier: true,
      createdBy: { select: { name: true } },
      annulledBy: { select: { name: true } },
      items: { include: { engine: true, sparePart: true }, orderBy: { id: "asc" } },
      extraCosts: { orderBy: { id: "asc" } },
      payments: paymentsDetail(),
    },
  });
  if (!p) return null;
  return {
    ...p,
    rateE4: parseRate(p.exchangeRate),
    saldoCents: balanceCents(p.totalCents, p.payments),
    extras: p.extraCosts.map((x) => {
      const rateE4 = parseRate(x.exchangeRate);
      return { ...x, rateE4, both: toBothCurrencies({ cents: x.amountCents, currency: x.currency }, rateE4) };
    }),
  };
}

export async function getSale(id: string) {
  const s = await prisma.sale.findUnique({
    where: { id },
    include: {
      customer: true,
      createdBy: { select: { name: true } },
      annulledBy: { select: { name: true } },
      items: { include: { engine: true, sparePart: true }, orderBy: { id: "asc" } },
      payments: paymentsDetail(),
    },
  });
  return s ? { ...s, rateE4: parseRate(s.exchangeRate), saldoCents: balanceCents(s.totalCents, s.payments) } : null;
}

// ---------------------------------------------------------------------
//  Inventario y contactos
// ---------------------------------------------------------------------

const engineWithCost = {
  purchaseItem: {
    select: {
      subtotalCents: true,
      extraBobCents: true,
      extraUsdCents: true,
      purchase: { select: { id: true, number: true, currency: true, exchangeRate: true, status: true, date: true } },
    },
  },
} as const;

export async function inventory() {
  const [engines, parts] = await Promise.all([
    prisma.engine.findMany({ include: engineWithCost, orderBy: [{ status: "asc" }, { brand: "asc" }, { code: "asc" }] }),
    prisma.sparePart.findMany({ orderBy: { sku: "asc" } }),
  ]);
  const enginesOut = engines.map((e) => {
    const pi = e.purchaseItem;
    // Costo del motor: su compra con el TC de la compra + su parte de flete, aduana, etc.
    const costBoth =
      pi && pi.purchase.status === "REGISTRADA"
        ? engineCostBoth({ ...pi, currency: pi.purchase.currency, rateE4: parseRate(pi.purchase.exchangeRate) })
        : null;
    return { ...e, costBoth };
  });
  return {
    engines: enginesOut,
    parts,
    valuation: stockValuation(
      enginesOut.filter((e) => e.status === "EN_STOCK"),
      parts.filter((p) => p.active),
    ),
  };
}

export async function contacts() {
  const [suppliers, customers] = await Promise.all([
    prisma.supplier.findMany({ include: { _count: { select: { purchases: true } } }, orderBy: { name: "asc" } }),
    prisma.customer.findMany({ include: { _count: { select: { sales: true } } }, orderBy: { name: "asc" } }),
  ]);
  return { suppliers, customers };
}

export async function listUsers() {
  return prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, createdAt: true }, orderBy: { createdAt: "asc" } });
}

// ---------------------------------------------------------------------
//  Saldos (cuentas por cobrar y por pagar)
// ---------------------------------------------------------------------

/** Saldos pendientes al día de hoy: ventas por cobrar y compras por pagar. */
export async function balancesData() {
  const [sales, purchases] = await Promise.all([
    prisma.sale.findMany({ where: { status: "REGISTRADA" }, include: { customer: { select: { name: true } }, payments: paymentsSummary } }),
    prisma.purchase.findMany({ where: { status: "REGISTRADA" }, include: { supplier: { select: { name: true } }, payments: paymentsSummary } }),
  ]);
  const input = (
    o: { id: string; number: number; date: Date; dueDate: Date | null; currency: "BOB" | "USD"; exchangeRate: { toString(): string }; totalCents: number; status: string; payments: { appliedCents: number; status: string }[] },
    party: string,
  ): BalanceInput => ({
    id: o.id,
    number: o.number,
    date: o.date,
    dueDate: o.dueDate,
    party,
    currency: o.currency,
    rateE4: parseRate(o.exchangeRate),
    totalCents: o.totalCents,
    status: o.status,
    payments: o.payments,
  });
  const hoy = todayLaPaz();
  return {
    porCobrar: buildBalances(sales.map((s) => input(s, s.customer.name)), hoy),
    porPagar: buildBalances(purchases.map((p) => input(p, p.supplier.name)), hoy),
  };
}

// ---------------------------------------------------------------------
//  Reportes y panel
// ---------------------------------------------------------------------

async function reportInputs(range: { gte: Date; lt: Date }) {
  const [sales, purchases] = await Promise.all([
    prisma.sale.findMany({
      where: { date: range, status: "REGISTRADA" },
      include: { customer: { select: { name: true } }, items: { include: { engine: true, sparePart: true }, orderBy: { id: "asc" } } },
      orderBy: [{ date: "asc" }, { number: "asc" }],
    }),
    prisma.purchase.findMany({
      where: { date: range, status: "REGISTRADA" },
      include: { supplier: { select: { name: true } }, extraCosts: true },
      orderBy: [{ date: "asc" }, { number: "asc" }],
    }),
  ]);
  const saleInputs: SaleInput[] = sales.map((s) => ({
    id: s.id,
    number: s.number,
    date: s.date,
    customer: s.customer.name,
    currency: s.currency,
    rateE4: parseRate(s.exchangeRate),
    totalCents: s.totalCents,
    paymentMethod: s.paymentMethod,
    status: s.status,
    items: s.items.map((i) => ({
      description: i.engine
        ? `Motor ${i.engine.code} n.º ${i.engine.serialNumber}`
        : `${i.sparePart?.sku ?? ""} ${i.sparePart?.name ?? ""}`.trim(),
      quantity: i.quantity,
      subtotalCents: i.subtotalCents,
      costBobCents: i.costBobCents,
      costUsdCents: i.costUsdCents,
    })),
  }));
  const purchaseInputs: PurchaseInput[] = purchases.map((p) => {
    // Cada costo extra se convierte con su propio tipo de cambio.
    const extras = p.extraCosts.map((x) => toBothCurrencies({ cents: x.amountCents, currency: x.currency }, parseRate(x.exchangeRate)));
    return {
      id: p.id,
      number: p.number,
      date: p.date,
      supplier: p.supplier.name,
      currency: p.currency,
      rateE4: parseRate(p.exchangeRate),
      totalCents: p.totalCents,
      status: p.status,
      extrasBobCents: sumCents(extras.map((x) => x.bobCents)),
      extrasUsdCents: sumCents(extras.map((x) => x.usdCents)),
    };
  });
  return { sales: saleInputs, purchases: purchaseInputs };
}

export async function reportData(desde: string, hasta: string) {
  return buildReport(await reportInputs(dayRange(desde, hasta)));
}

export async function dashboardData(month: string) {
  const months = lastMonths(month, 6);
  const { desde } = monthBounds(months[0]);
  const { hasta } = monthBounds(month);
  const monthRange = monthBounds(month);

  const [series, report, inv, recentSales, recentPurchases, balances] = await Promise.all([
    reportInputs(dayRange(desde, hasta)).then((inputs) => buildReport(inputs)),
    reportData(monthRange.desde, monthRange.hasta),
    inventory(),
    prisma.sale.findMany({ take: 5, orderBy: { createdAt: "desc" }, include: { customer: { select: { name: true } } } }),
    prisma.purchase.findMany({ take: 5, orderBy: { createdAt: "desc" }, include: { supplier: { select: { name: true } } } }),
    balancesData(),
  ]);

  // Más vendidos del mes por margen en Bs
  const top = new Map<string, { articulo: string; cantidad: number; margenBobCents: number; margenUsdCents: number }>();
  for (const m of report.margen) {
    const t = top.get(m.articulo) ?? { articulo: m.articulo, cantidad: 0, margenBobCents: 0, margenUsdCents: 0 };
    t.cantidad += m.cantidad;
    t.margenBobCents += m.margenBobCents;
    t.margenUsdCents += m.margenUsdCents;
    top.set(m.articulo, t);
  }

  return {
    report,
    porCobrar: balances.porCobrar.total,
    porCobrarVencidas: balances.porCobrar.filas.filter((f) => f.vencida).length,
    porPagar: balances.porPagar.total,
    series: monthlySeries(
      months,
      series.ventas.map((v) => ({ date: v.fecha, bobCents: v.totalBobCents })),
      series.compras.map((c) => ({ date: c.fecha, bobCents: c.costoTotalBobCents })),
    ),
    valuation: inv.valuation,
    enginesInStock: inv.engines.filter((e) => e.status === "EN_STOCK"),
    lowStock: inv.parts.filter((p) => p.active && p.stock <= p.minStock),
    top: [...top.values()].sort((a, b) => b.margenBobCents - a.margenBobCents).slice(0, 5),
    recent: [
      ...recentSales.map((s) => ({
        kind: "VENTA" as const,
        id: s.id,
        number: s.number,
        date: s.date,
        who: s.customer.name,
        currency: s.currency,
        totalCents: s.totalCents,
        status: s.status,
      })),
      ...recentPurchases.map((p) => ({
        kind: "COMPRA" as const,
        id: p.id,
        number: p.number,
        date: p.date,
        who: p.supplier.name,
        currency: p.currency,
        totalCents: p.totalCents,
        status: p.status,
      })),
    ]
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 6),
  };
}

// ---------------------------------------------------------------------
//  Cotizaciones y garantías
// ---------------------------------------------------------------------

export async function listQuotes() {
  const rows = await prisma.quote.findMany({
    orderBy: [{ date: "desc" }, { number: "desc" }],
    take: 200,
    include: { sale: { select: { id: true, number: true } }, _count: { select: { items: true } } },
  });
  return rows.map((q) => ({ ...q, rateE4: parseRate(q.exchangeRate) }));
}

export async function getQuote(id: string) {
  const q = await prisma.quote.findUnique({
    where: { id },
    include: {
      customer: true,
      createdBy: { select: { name: true } },
      sale: { select: { id: true, number: true } },
      items: { include: { engine: true, sparePart: true }, orderBy: { id: "asc" } },
    },
  });
  return q ? { ...q, rateE4: parseRate(q.exchangeRate) } : null;
}

export type QuotePrefillLine =
  | { kind: "MOTOR"; engineId: string; unitPriceCents: number; warrantyDays: number | null }
  | { kind: "REPUESTO"; sparePartId: string; quantity: number; unitPriceCents: number; warrantyDays: number | null };

/** Datos para precargar una venta desde una cotización vigente. */
export async function quoteForSale(id: string) {
  const q = await prisma.quote.findUnique({ where: { id }, include: { items: { include: { engine: true, sparePart: true } } } });
  if (!q || q.status !== "VIGENTE") return null;
  return {
    id: q.id,
    number: q.number,
    customerId: q.customerId,
    customerName: q.customerName,
    customerPhone: q.customerPhone,
    currency: q.currency,
    rateE4: parseRate(q.exchangeRate),
    // Solo lo que todavía se puede vender: motores en stock y repuestos con stock.
    lines: q.items.flatMap<QuotePrefillLine>((i) => {
      if (i.engineId) {
        return i.engine?.status === "EN_STOCK"
          ? [{ kind: "MOTOR" as const, engineId: i.engineId, unitPriceCents: i.unitPriceCents, warrantyDays: i.warrantyDays }]
          : [];
      }
      return i.sparePartId && (i.sparePart?.stock ?? 0) > 0
        ? [{ kind: "REPUESTO" as const, sparePartId: i.sparePartId, quantity: i.quantity, unitPriceCents: i.unitPriceCents, warrantyDays: i.warrantyDays }]
        : [];
    }),
    skipped: q.items.length,
  };
}

/** Artículos vendidos con garantía (ventas vigentes) y sus reclamos. */
export async function warrantiesData() {
  return prisma.saleItem.findMany({
    where: { warrantyDays: { gt: 0 }, sale: { status: "REGISTRADA" } },
    include: {
      sale: { select: { id: true, number: true, date: true, customer: { select: { name: true, phone: true } } } },
      engine: true,
      sparePart: true,
      claims: { include: { createdBy: { select: { name: true } } }, orderBy: { date: "desc" } },
    },
    orderBy: { sale: { date: "desc" } },
  });
}
