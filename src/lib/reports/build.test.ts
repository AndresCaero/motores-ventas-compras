import { describe, expect, it } from "vitest";
import { buildReport, type PurchaseInput, type SaleInput } from "./build";

const ventas: SaleInput[] = [
  {
    id: "s1",
    number: 1,
    date: new Date("2026-11-20T20:15:00Z"),
    customer: "Taller Rodríguez",
    currency: "USD",
    rateE4: 71000,
    totalCents: 666000,
    paymentMethod: "EFECTIVO",
    status: "REGISTRADA",
    items: [
      { description: "Motor 1KD-7712345", quantity: 1, subtotalCents: 650000, costBobCents: 3340800, costUsdCents: 480000 },
      { description: "EMP-1KD Kit de empaquetaduras", quantity: 1, subtotalCents: 16000, costBobCents: 85000, costUsdCents: 12057 },
    ],
  },
  {
    id: "s2",
    number: 2,
    date: new Date("2026-11-24T15:00:00Z"),
    customer: "Juan Pérez",
    currency: "BOB",
    rateE4: 70500,
    totalCents: 135000,
    paymentMethod: "QR",
    status: "REGISTRADA",
    items: [
      { description: "FIL-90915 Filtro", quantity: 5, subtotalCents: 40000, costBobCents: 23725, costUsdCents: 3375 },
      { description: "BAG-1KD Bomba", quantity: 1, subtotalCents: 95000, costBobCents: 62000, costUsdCents: 8794 },
    ],
  },
  {
    id: "s3",
    number: 3,
    date: new Date("2026-11-25T15:00:00Z"),
    customer: "Anulada",
    currency: "BOB",
    rateE4: 70500,
    totalCents: 999999,
    paymentMethod: "QR",
    status: "ANULADA",
    items: [{ description: "x", quantity: 1, subtotalCents: 999999, costBobCents: 1, costUsdCents: 1 }],
  },
];

const compras: PurchaseInput[] = [
  { id: "p1", number: 1, date: new Date("2026-11-03T18:00:00Z"), supplier: "Importadora", currency: "USD", rateE4: 69600, totalCents: 1130000, status: "REGISTRADA" },
  { id: "p2", number: 2, date: new Date("2026-11-06T14:30:00Z"), supplier: "Repuestos El Alto", currency: "BOB", rateE4: 70500, totalCents: 1258000, status: "REGISTRADA" },
  { id: "p3", number: 3, date: new Date("2026-11-07T14:30:00Z"), supplier: "Anulada", currency: "BOB", rateE4: 70500, totalCents: 500, status: "ANULADA" },
];

describe("reporte de ventas, compras y margen", () => {
  const r = buildReport({ sales: ventas, purchases: compras });

  it("deja fuera las operaciones anuladas", () => {
    expect(r.ventas.map((v) => v.numero)).toEqual([1, 2]);
    expect(r.compras.map((c) => c.numero)).toEqual([1, 2]);
  });

  it("convierte cada venta con su propio tipo de cambio", () => {
    expect(r.ventas[0]).toMatchObject({ moneda: "USD", tcE4: 71000, totalCents: 666000, totalBobCents: 4728600, totalUsdCents: 666000 });
    // Bs 1.350 a 7,05 = 191,489… → $us 191,49
    expect(r.ventas[1]).toMatchObject({ moneda: "BOB", totalBobCents: 135000, totalUsdCents: 19149 });
  });

  it("el margen de cada venta es su total convertido menos la foto de costo", () => {
    expect(r.ventas[0]).toMatchObject({
      costoBobCents: 3425800,
      costoUsdCents: 492057,
      margenBobCents: 4728600 - 3425800,
      margenUsdCents: 666000 - 492057,
    });
    expect(r.ventas[1]).toMatchObject({ margenBobCents: 135000 - 85725, margenUsdCents: 19149 - 12169 });
  });

  it("detalla el margen por artículo vendido", () => {
    expect(r.margen).toHaveLength(4);
    expect(r.margen[0]).toMatchObject({
      venta: 1,
      articulo: "Motor 1KD-7712345",
      ventaBobCents: 4615000,
      margenBobCents: 4615000 - 3340800,
      margenUsdCents: 170000,
    });
  });

  it("convierte las compras con su tipo de cambio", () => {
    expect(r.compras[0]).toMatchObject({ totalBobCents: 7864800, totalUsdCents: 1130000 });
    // Bs 12.580 a 7,05 = 1.784,397… → $us 1.784,40
    expect(r.compras[1]).toMatchObject({ totalBobCents: 1258000, totalUsdCents: 178440 });
  });

  it("los totales son la suma de las filas", () => {
    expect(r.totales.ventas).toEqual({ bobCents: 4728600 + 135000, usdCents: 666000 + 19149 });
    expect(r.totales.compras).toEqual({ bobCents: 7864800 + 1258000, usdCents: 1130000 + 178440 });
    expect(r.totales.margen).toEqual({
      bobCents: r.ventas[0].margenBobCents + r.ventas[1].margenBobCents,
      usdCents: r.ventas[0].margenUsdCents + r.ventas[1].margenUsdCents,
    });
    expect(r.totales.cantidadVentas).toBe(2);
    expect(r.totales.cantidadCompras).toBe(2);
  });

  it("las compras suman sus costos extra (flete, aduana) en ambas monedas", () => {
    const conExtras = buildReport({
      sales: [],
      purchases: [{ ...compras[0], extrasBobCents: 140000, extrasUsdCents: 20057 }],
    });
    expect(conExtras.compras[0]).toMatchObject({
      totalBobCents: 7864800,
      extrasBobCents: 140000,
      extrasUsdCents: 20057,
      costoTotalBobCents: 7864800 + 140000,
      costoTotalUsdCents: 1130000 + 20057,
    });
    expect(conExtras.totales.costosExtra).toEqual({ bobCents: 140000, usdCents: 20057 });
    expect(conExtras.totales.compras).toEqual({ bobCents: 7864800 + 140000, usdCents: 1130000 + 20057 });
  });

  it("un período vacío da ceros", () => {
    const vacio = buildReport({ sales: [], purchases: [] });
    expect(vacio.totales.ventas).toEqual({ bobCents: 0, usdCents: 0 });
    expect(vacio.margen).toEqual([]);
  });
});
