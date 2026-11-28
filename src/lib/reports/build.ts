/**
 * Arma el reporte de ventas, compras y margen (puro, sin base de datos).
 * Cada monto se lleva a Bs y USD con el tipo de cambio de SU operación
 * (ADR-0002). El margen usa la foto de costo guardada en cada línea de venta.
 * El panel usa esta misma función: el panel y el reporte siempre cuadran.
 */
import { sumCents, toBothCurrencies, type BothCurrencies, type Currency } from "@/lib/money/money";

export type SaleInput = {
  id: string;
  number: number;
  date: Date;
  customer: string;
  currency: Currency;
  rateE4: number;
  totalCents: number;
  paymentMethod: string;
  status: string;
  items: { description: string; quantity: number; subtotalCents: number; costBobCents: number; costUsdCents: number }[];
};

export type PurchaseInput = {
  id: string;
  number: number;
  date: Date;
  supplier: string;
  currency: Currency;
  rateE4: number;
  totalCents: number;
  status: string;
  /** Costos extra de la compra (flete, aduana…), ya convertidos con su propio TC. */
  extrasBobCents?: number;
  extrasUsdCents?: number;
};

export type SaleRow = {
  id: string;
  numero: number;
  fecha: Date;
  cliente: string;
  formaPago: string;
  moneda: Currency;
  tcE4: number;
  totalCents: number;
  totalBobCents: number;
  totalUsdCents: number;
  costoBobCents: number;
  costoUsdCents: number;
  margenBobCents: number;
  margenUsdCents: number;
};

export type PurchaseRow = {
  id: string;
  numero: number;
  fecha: Date;
  proveedor: string;
  moneda: Currency;
  tcE4: number;
  totalCents: number;
  totalBobCents: number;
  totalUsdCents: number;
  extrasBobCents: number;
  extrasUsdCents: number;
  costoTotalBobCents: number;
  costoTotalUsdCents: number;
};

export type MarginRow = {
  venta: number;
  fecha: Date;
  cliente: string;
  articulo: string;
  cantidad: number;
  ventaBobCents: number;
  costoBobCents: number;
  margenBobCents: number;
  ventaUsdCents: number;
  costoUsdCents: number;
  margenUsdCents: number;
};

export type Report = {
  ventas: SaleRow[];
  compras: PurchaseRow[];
  margen: MarginRow[];
  totales: {
    ventas: BothCurrencies;
    /** Mercadería + costos extra. */
    compras: BothCurrencies;
    costosExtra: BothCurrencies;
    costoVendido: BothCurrencies;
    margen: BothCurrencies;
    cantidadVentas: number;
    cantidadCompras: number;
  };
};

const both = (bob: number[], usd: number[]): BothCurrencies => ({ bobCents: sumCents(bob), usdCents: sumCents(usd) });

export function buildReport(input: { sales: SaleInput[]; purchases: PurchaseInput[] }): Report {
  const sales = input.sales.filter((s) => s.status !== "ANULADA");
  const purchases = input.purchases.filter((p) => p.status !== "ANULADA");

  const ventas: SaleRow[] = sales.map((s) => {
    const total = toBothCurrencies({ cents: s.totalCents, currency: s.currency }, s.rateE4);
    const costoBobCents = sumCents(s.items.map((i) => i.costBobCents));
    const costoUsdCents = sumCents(s.items.map((i) => i.costUsdCents));
    return {
      id: s.id,
      numero: s.number,
      fecha: s.date,
      cliente: s.customer,
      formaPago: s.paymentMethod,
      moneda: s.currency,
      tcE4: s.rateE4,
      totalCents: s.totalCents,
      totalBobCents: total.bobCents,
      totalUsdCents: total.usdCents,
      costoBobCents,
      costoUsdCents,
      margenBobCents: total.bobCents - costoBobCents,
      margenUsdCents: total.usdCents - costoUsdCents,
    };
  });

  const margen: MarginRow[] = sales.flatMap((s) =>
    s.items.map((i) => {
      const venta = toBothCurrencies({ cents: i.subtotalCents, currency: s.currency }, s.rateE4);
      return {
        venta: s.number,
        fecha: s.date,
        cliente: s.customer,
        articulo: i.description,
        cantidad: i.quantity,
        ventaBobCents: venta.bobCents,
        costoBobCents: i.costBobCents,
        margenBobCents: venta.bobCents - i.costBobCents,
        ventaUsdCents: venta.usdCents,
        costoUsdCents: i.costUsdCents,
        margenUsdCents: venta.usdCents - i.costUsdCents,
      };
    }),
  );

  const compras: PurchaseRow[] = purchases.map((p) => {
    const total = toBothCurrencies({ cents: p.totalCents, currency: p.currency }, p.rateE4);
    return {
      id: p.id,
      numero: p.number,
      fecha: p.date,
      proveedor: p.supplier,
      moneda: p.currency,
      tcE4: p.rateE4,
      totalCents: p.totalCents,
      totalBobCents: total.bobCents,
      totalUsdCents: total.usdCents,
      extrasBobCents: p.extrasBobCents ?? 0,
      extrasUsdCents: p.extrasUsdCents ?? 0,
      costoTotalBobCents: total.bobCents + (p.extrasBobCents ?? 0),
      costoTotalUsdCents: total.usdCents + (p.extrasUsdCents ?? 0),
    };
  });

  return {
    ventas,
    compras,
    margen,
    totales: {
      ventas: both(ventas.map((v) => v.totalBobCents), ventas.map((v) => v.totalUsdCents)),
      compras: both(compras.map((c) => c.costoTotalBobCents), compras.map((c) => c.costoTotalUsdCents)),
      costosExtra: both(compras.map((c) => c.extrasBobCents), compras.map((c) => c.extrasUsdCents)),
      costoVendido: both(ventas.map((v) => v.costoBobCents), ventas.map((v) => v.costoUsdCents)),
      margen: both(ventas.map((v) => v.margenBobCents), ventas.map((v) => v.margenUsdCents)),
      cantidadVentas: ventas.length,
      cantidadCompras: compras.length,
    },
  };
}
