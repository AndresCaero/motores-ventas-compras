/**
 * Cálculos del panel (puros). Los totales del mes salen de `buildReport`,
 * así el panel y el reporte siempre dan lo mismo.
 */
import { lineSubtotalCents, sumCents, toBothCurrencies, type BothCurrencies, type OperationAmount } from "@/lib/money/money";
import { monthKey } from "@/lib/fechas";

export type StockValuation = {
  motores: { cantidad: number } & BothCurrencies;
  repuestos: { unidades: number } & BothCurrencies;
  total: BothCurrencies;
};

/** Motores en stock al costo de su compra (TC de la compra) + repuestos × costo promedio. */
export function stockValuation(
  engines: { cost: OperationAmount | null }[],
  parts: { stock: number; avgCostBobCents: number; avgCostUsdCents: number }[],
): StockValuation {
  const engineCosts = engines.flatMap((e) => (e.cost ? [toBothCurrencies(e.cost, e.cost.rateE4)] : []));
  const inStock = parts.filter((p) => p.stock > 0);
  const motores = {
    cantidad: engines.length,
    bobCents: sumCents(engineCosts.map((c) => c.bobCents)),
    usdCents: sumCents(engineCosts.map((c) => c.usdCents)),
  };
  const repuestos = {
    unidades: inStock.reduce((n, p) => n + p.stock, 0),
    bobCents: sumCents(inStock.map((p) => lineSubtotalCents(p.stock, p.avgCostBobCents))),
    usdCents: sumCents(inStock.map((p) => lineSubtotalCents(p.stock, p.avgCostUsdCents))),
  };
  return {
    motores,
    repuestos,
    total: { bobCents: motores.bobCents + repuestos.bobCents, usdCents: motores.usdCents + repuestos.usdCents },
  };
}

export type MonthPoint = { mes: string; ventasBobCents: number; comprasBobCents: number };

/** Ventas y compras en Bs por mes (según La Paz), con ceros en los meses sin operaciones. */
export function monthlySeries(
  months: string[],
  sales: { date: Date; bobCents: number }[],
  purchases: { date: Date; bobCents: number }[],
): MonthPoint[] {
  const points = new Map(months.map((m) => [m, { mes: m, ventasBobCents: 0, comprasBobCents: 0 }]));
  for (const s of sales) {
    const p = points.get(monthKey(s.date));
    if (p) p.ventasBobCents += s.bobCents;
  }
  for (const c of purchases) {
    const p = points.get(monthKey(c.date));
    if (p) p.comprasBobCents += c.bobCents;
  }
  return [...points.values()];
}
