import { describe, expect, it } from "vitest";
import {
  buildPurchase,
  buildSale,
  lineMarginBoth,
  movingAverageCost,
  OperationError,
  removeFromAverage,
  type EngineForSale,
  type PartForSale,
} from "./rules";

const TC_696 = 69600;

describe("costo promedio ponderado", () => {
  it("con stock 0 el promedio es el costo de la compra", () => {
    expect(movingAverageCost(0, 0, 5, 1000)).toBe(1000);
    expect(movingAverageCost(0, 777, 5, 1000)).toBe(1000);
  });

  it("pondera por cantidad", () => {
    expect(movingAverageCost(2, 10000, 2, 20000)).toBe(15000);
    expect(movingAverageCost(3, 10000, 1, 20000)).toBe(12500);
  });

  it("redondea al centavo con redondeo bancario", () => {
    // (1×100 + 2×101) / 3 = 100,666… → 101
    expect(movingAverageCost(1, 100, 2, 101)).toBe(101);
    // (1×1 + 1×2) / 2 = 1,5 → 2 (par)
    expect(movingAverageCost(1, 1, 1, 2)).toBe(2);
    // (1×2 + 1×3) / 2 = 2,5 → 2 (par)
    expect(movingAverageCost(1, 2, 1, 3)).toBe(2);
  });

  it("quitar una compra devuelve el promedio anterior", () => {
    const avg = movingAverageCost(2, 10000, 2, 20000); // 4 unidades a 150
    expect(removeFromAverage(4, avg, 2, 20000)).toBe(10000);
  });

  it("si no queda stock conserva el último promedio", () => {
    expect(removeFromAverage(2, 15000, 2, 20000)).toBe(15000);
  });

  it("nunca devuelve un promedio negativo", () => {
    expect(removeFromAverage(3, 100, 2, 10000)).toBe(0);
  });

  it("rechaza datos inválidos", () => {
    expect(() => movingAverageCost(-1, 0, 1, 1)).toThrow(OperationError);
    expect(() => movingAverageCost(0, 0, 0, 1)).toThrow(OperationError);
    expect(() => removeFromAverage(1, 100, 2, 100)).toThrow(OperationError);
  });
});

describe("armar una compra", () => {
  it("calcula subtotales, total y el costo unitario en ambas monedas", () => {
    const p = buildPurchase({
      currency: "USD",
      rateE4: TC_696,
      lines: [
        { kind: "MOTOR", serialNumber: "1KD-1", unitCostCents: 480000 },
        { kind: "REPUESTO", sparePartKey: "EMP-1KD", quantity: 3, unitCostCents: 12000 },
      ],
    });
    expect(p.totalCents).toBe(480000 + 36000);
    expect(p.lines[0]).toMatchObject({ quantity: 1, subtotalCents: 480000, unitCost: { usdCents: 480000, bobCents: 3340800 } });
    expect(p.lines[1]).toMatchObject({ quantity: 3, subtotalCents: 36000, unitCost: { usdCents: 12000, bobCents: 83520 } });
  });

  it("exige al menos una línea", () => {
    expect(() => buildPurchase({ currency: "BOB", rateE4: TC_696, lines: [] })).toThrow(/al menos/);
  });

  it("no acepta el mismo número de motor dos veces", () => {
    expect(() =>
      buildPurchase({
        currency: "USD",
        rateE4: TC_696,
        lines: [
          { kind: "MOTOR", serialNumber: "1KD-1", unitCostCents: 1 },
          { kind: "MOTOR", serialNumber: " 1kd-1 ", unitCostCents: 1 },
        ],
      }),
    ).toThrow(/repetido/);
  });

  it("exige número de motor", () => {
    expect(() =>
      buildPurchase({ currency: "USD", rateE4: TC_696, lines: [{ kind: "MOTOR", serialNumber: "  ", unitCostCents: 1 }] }),
    ).toThrow(/número de motor/);
  });

  it("valida el tipo de cambio", () => {
    expect(() =>
      buildPurchase({ currency: "USD", rateE4: 0, lines: [{ kind: "MOTOR", serialNumber: "A", unitCostCents: 1 }] }),
    ).toThrow(OperationError);
  });

  it("valida cantidades y costos", () => {
    expect(() =>
      buildPurchase({
        currency: "BOB",
        rateE4: TC_696,
        lines: [{ kind: "REPUESTO", sparePartKey: "X", quantity: 0, unitCostCents: 100 }],
      }),
    ).toThrow(OperationError);
    expect(() =>
      buildPurchase({
        currency: "BOB",
        rateE4: TC_696,
        lines: [{ kind: "REPUESTO", sparePartKey: "X", quantity: 1, unitCostCents: -1 }],
      }),
    ).toThrow(OperationError);
  });
});

describe("armar una venta", () => {
  const engines: EngineForSale[] = [
    { id: "e1", serialNumber: "1KD-1", status: "EN_STOCK", cost: { cents: 480000, currency: "USD", rateE4: TC_696 } },
    { id: "e2", serialNumber: "QR25-1", status: "VENDIDO", cost: { cents: 290000, currency: "USD", rateE4: TC_696 } },
    { id: "e3", serialNumber: "SIN-COMPRA", status: "EN_STOCK", cost: null },
  ];
  const parts: PartForSale[] = [
    { id: "p1", sku: "EMP-1KD", stock: 3, avgCostBobCents: 85000, avgCostUsdCents: 12057 },
  ];

  it("calcula el total y la foto de costo de cada línea en Bs y USD", () => {
    const s = buildSale(
      {
        currency: "USD",
        rateE4: 71000,
        lines: [
          { kind: "MOTOR", engineId: "e1", unitPriceCents: 650000 },
          { kind: "REPUESTO", sparePartId: "p1", quantity: 2, unitPriceCents: 16000 },
        ],
      },
      { engines, parts },
    );
    expect(s.totalCents).toBe(650000 + 32000);
    // Motor: costo de su compra, USD 4.800 a 6,96 = Bs 33.408
    expect(s.lines[0]).toMatchObject({ quantity: 1, subtotalCents: 650000, costBobCents: 3340800, costUsdCents: 480000 });
    // Repuesto: cantidad × costo promedio en cada moneda
    expect(s.lines[1]).toMatchObject({ quantity: 2, subtotalCents: 32000, costBobCents: 170000, costUsdCents: 24114 });
  });

  it("no vende un motor que no está en stock", () => {
    expect(() =>
      buildSale({ currency: "USD", rateE4: 71000, lines: [{ kind: "MOTOR", engineId: "e2", unitPriceCents: 1 }] }, { engines, parts }),
    ).toThrow(/QR25-1.*no está en stock/);
  });

  it("no vende el mismo motor dos veces en una venta", () => {
    expect(() =>
      buildSale(
        {
          currency: "USD",
          rateE4: 71000,
          lines: [
            { kind: "MOTOR", engineId: "e1", unitPriceCents: 1 },
            { kind: "MOTOR", engineId: "e1", unitPriceCents: 1 },
          ],
        },
        { engines, parts },
      ),
    ).toThrow(/repetido/);
  });

  it("no vende un motor sin compra registrada (no hay costo)", () => {
    expect(() =>
      buildSale({ currency: "USD", rateE4: 71000, lines: [{ kind: "MOTOR", engineId: "e3", unitPriceCents: 1 }] }, { engines, parts }),
    ).toThrow(/compra/);
  });

  it("suma líneas repetidas del mismo repuesto para controlar el stock", () => {
    expect(() =>
      buildSale(
        {
          currency: "BOB",
          rateE4: 71000,
          lines: [
            { kind: "REPUESTO", sparePartId: "p1", quantity: 2, unitPriceCents: 100 },
            { kind: "REPUESTO", sparePartId: "p1", quantity: 2, unitPriceCents: 100 },
          ],
        },
        { engines, parts },
      ),
    ).toThrow(/Stock insuficiente de EMP-1KD: hay 3, se piden 4/);
  });

  it("rechaza artículos inexistentes", () => {
    expect(() =>
      buildSale({ currency: "BOB", rateE4: 71000, lines: [{ kind: "MOTOR", engineId: "zz", unitPriceCents: 1 }] }, { engines, parts }),
    ).toThrow(/no existe/);
    expect(() =>
      buildSale(
        { currency: "BOB", rateE4: 71000, lines: [{ kind: "REPUESTO", sparePartId: "zz", quantity: 1, unitPriceCents: 1 }] },
        { engines, parts },
      ),
    ).toThrow(/no existe/);
  });
});

describe("margen de una línea de venta", () => {
  it("venta convertida con su TC menos la foto de costo", () => {
    const m = lineMarginBoth(
      { subtotalCents: 650000, currency: "USD", rateE4: 71000 },
      { costBobCents: 3340800, costUsdCents: 480000 },
    );
    expect(m).toEqual({ bobCents: 4615000 - 3340800, usdCents: 170000 });
  });
});
