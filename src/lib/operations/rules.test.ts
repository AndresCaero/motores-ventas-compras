import { describe, expect, it } from "vitest";
import {
  applyPayment,
  averageAfterAdding,
  averageAfterRemoving,
  balanceCents,
  buildPurchase,
  buildSale,
  engineCostBoth,
  isOverdue,
  lineMarginBoth,
  OperationError,
  prorate,
  type EngineForSale,
  type PartForSale,
} from "./rules";

const TC_696 = 69600;

describe("costo promedio ponderado (por costo total de lo que entra)", () => {
  it("con stock 0 el promedio es el costo de lo que entra", () => {
    expect(averageAfterAdding(0, 0, 5, 5000)).toBe(1000);
    expect(averageAfterAdding(0, 777, 5, 5000)).toBe(1000);
  });

  it("pondera por cantidad", () => {
    expect(averageAfterAdding(2, 10000, 2, 40000)).toBe(15000);
    expect(averageAfterAdding(3, 10000, 1, 20000)).toBe(12500);
  });

  it("redondea al centavo con redondeo bancario", () => {
    expect(averageAfterAdding(1, 100, 2, 202)).toBe(101); // 100,666…
    expect(averageAfterAdding(1, 1, 1, 2)).toBe(2); // 1,5 → 2
    expect(averageAfterAdding(1, 2, 1, 3)).toBe(2); // 2,5 → 2
    expect(averageAfterAdding(0, 0, 3, 1000)).toBe(333); // costo que no es múltiplo de la cantidad
  });

  it("quitar una compra devuelve el promedio anterior", () => {
    expect(averageAfterRemoving(4, 15000, 2, 40000)).toBe(10000);
  });

  it("si no queda stock conserva el último promedio", () => {
    expect(averageAfterRemoving(2, 15000, 2, 40000)).toBe(15000);
  });

  it("nunca devuelve un promedio negativo", () => {
    expect(averageAfterRemoving(3, 100, 2, 20000)).toBe(0);
  });

  it("rechaza datos inválidos", () => {
    expect(() => averageAfterAdding(-1, 0, 1, 1)).toThrow(OperationError);
    expect(() => averageAfterAdding(0, 0, 0, 1)).toThrow(OperationError);
    expect(() => averageAfterRemoving(1, 100, 2, 200)).toThrow(OperationError);
  });
});

describe("prorrateo", () => {
  it("reparte exacto con el método del resto mayor", () => {
    expect(prorate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(prorate(1000, [480000, 290000, 360000])).toEqual([425, 257, 318]);
  });

  it("la suma siempre es el total", () => {
    const parts = prorate(20057, [480000, 36000]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(20057);
  });

  it("si todos los pesos son cero reparte parejo", () => {
    expect(prorate(10, [0, 0])).toEqual([5, 5]);
    expect(prorate(0, [3, 4])).toEqual([0, 0]);
    expect(prorate(5, [])).toEqual([]);
  });

  it("rechaza totales o pesos negativos", () => {
    expect(() => prorate(-1, [1])).toThrow(OperationError);
    expect(() => prorate(1, [-1, 2])).toThrow(OperationError);
  });
});

describe("costo de un motor", () => {
  it("es su compra con el TC de la compra más su parte de costos extra", () => {
    expect(
      engineCostBoth({ subtotalCents: 480000, currency: "USD", rateE4: TC_696, extraBobCents: 70000, extraUsdCents: 10057 }),
    ).toEqual({ bobCents: 3410800, usdCents: 490057 });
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
    expect(p.lines[1]).toMatchObject({ quantity: 3, subtotalCents: 36000, landed: { usdCents: 36000, bobCents: 250560 } });
    expect(p.extrasTotal).toEqual({ bobCents: 0, usdCents: 0 });
  });

  it("prorratea los costos extra (cada uno con su TC) según el subtotal de cada línea", () => {
    const p = buildPurchase({
      currency: "USD",
      rateE4: TC_696,
      lines: [
        { kind: "MOTOR", serialNumber: "1KD-1", unitCostCents: 480000 },
        { kind: "REPUESTO", sparePartKey: "EMP-1KD", quantity: 3, unitCostCents: 12000 },
      ],
      extras: [
        { cents: 70000, currency: "BOB", rateE4: TC_696 }, // flete Bs 700 = $us 100,57
        { cents: 10000, currency: "USD", rateE4: 70000 }, // aduana $us 100 = Bs 700 (a 7,00)
      ],
    });
    expect(p.extrasTotal).toEqual({ bobCents: 140000, usdCents: 20057 });
    // $us 200,57 en proporción 480:36 = 186,5767 y 13,9933 → el centavo que sobra va a la primera línea.
    expect(p.lines[0]).toMatchObject({ extra: { bobCents: 130233, usdCents: 18658 }, landed: { bobCents: 3471033, usdCents: 498658 } });
    expect(p.lines[1]).toMatchObject({ extra: { bobCents: 9767, usdCents: 1399 }, landed: { bobCents: 260327, usdCents: 37399 } });
  });

  it("valida los costos extra", () => {
    const base = { currency: "USD" as const, rateE4: TC_696, lines: [{ kind: "MOTOR" as const, serialNumber: "A", unitCostCents: 1 }] };
    expect(() => buildPurchase({ ...base, extras: [{ cents: 0, currency: "BOB", rateE4: TC_696 }] })).toThrow(OperationError);
    expect(() => buildPurchase({ ...base, extras: [{ cents: 100, currency: "BOB", rateE4: 0 }] })).toThrow(OperationError);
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
      buildPurchase({ currency: "BOB", rateE4: TC_696, lines: [{ kind: "REPUESTO", sparePartKey: "X", quantity: 0, unitCostCents: 100 }] }),
    ).toThrow(OperationError);
    expect(() =>
      buildPurchase({ currency: "BOB", rateE4: TC_696, lines: [{ kind: "REPUESTO", sparePartKey: "X", quantity: 1, unitCostCents: -1 }] }),
    ).toThrow(OperationError);
  });
});

describe("armar una venta", () => {
  const engines: EngineForSale[] = [
    { id: "e1", serialNumber: "1KD-1", status: "EN_STOCK", costBoth: { bobCents: 3340800, usdCents: 480000 } },
    { id: "e2", serialNumber: "QR25-1", status: "VENDIDO", costBoth: { bobCents: 2018400, usdCents: 290000 } },
    { id: "e3", serialNumber: "SIN-COMPRA", status: "EN_STOCK", costBoth: null },
  ];
  const parts: PartForSale[] = [{ id: "p1", sku: "EMP-1KD", stock: 3, avgCostBobCents: 85000, avgCostUsdCents: 12057 }];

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
    expect(s.lines[0]).toMatchObject({ quantity: 1, subtotalCents: 650000, costBobCents: 3340800, costUsdCents: 480000 });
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

describe("pagos y saldos", () => {
  it("el saldo es el total menos los pagos vigentes", () => {
    expect(
      balanceCents(100000, [
        { appliedCents: 30000, status: "REGISTRADA" },
        { appliedCents: 20000, status: "ANULADA" },
      ]),
    ).toBe(70000);
    expect(balanceCents(100000, [])).toBe(100000);
  });

  it("un pago en la misma moneda se aplica tal cual", () => {
    expect(applyPayment({ balanceCents: 100000, opCurrency: "USD", payCurrency: "USD", amountCents: 50000, rateE4: TC_696 })).toBe(50000);
  });

  it("un pago en otra moneda se aplica convertido con el TC del pago", () => {
    // Saldo $us 1.000; paga Bs 3.480 a 6,96 → $us 500
    expect(applyPayment({ balanceCents: 100000, opCurrency: "USD", payCurrency: "BOB", amountCents: 348000, rateE4: TC_696 })).toBe(50000);
  });

  it("no acepta pagar más que el saldo", () => {
    expect(() => applyPayment({ balanceCents: 50000, opCurrency: "USD", payCurrency: "USD", amountCents: 60000, rateE4: TC_696 })).toThrow(
      /saldo/,
    );
  });

  it("tolera 1 centavo de redondeo al pagar todo el saldo en otra moneda", () => {
    // Bs 232,02 a 6,96 = $us 33,336… → 33,34; el saldo era 33,33
    expect(applyPayment({ balanceCents: 3333, opCurrency: "USD", payCurrency: "BOB", amountCents: 23202, rateE4: TC_696 })).toBe(3333);
  });

  it("rechaza montos no positivos o tipo de cambio inválido", () => {
    expect(() => applyPayment({ balanceCents: 100, opCurrency: "BOB", payCurrency: "BOB", amountCents: 0, rateE4: TC_696 })).toThrow(
      OperationError,
    );
    expect(() => applyPayment({ balanceCents: 100, opCurrency: "BOB", payCurrency: "USD", amountCents: 10, rateE4: 0 })).toThrow(
      OperationError,
    );
  });

  it("una cuenta está vencida si pasó la fecha y tiene saldo", () => {
    const ayer = new Date("2026-11-27T16:00:00Z");
    expect(isOverdue(ayer, 100, "2026-11-28")).toBe(true);
    expect(isOverdue(ayer, 0, "2026-11-28")).toBe(false);
    expect(isOverdue(new Date("2026-11-28T16:00:00Z"), 100, "2026-11-28")).toBe(false);
    expect(isOverdue(null, 100, "2026-11-28")).toBe(false);
  });
});
