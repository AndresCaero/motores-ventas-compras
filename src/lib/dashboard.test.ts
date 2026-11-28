import { describe, expect, it } from "vitest";
import { monthlySeries, stockValuation } from "./dashboard";

describe("stock valorizado a costo", () => {
  it("suma motores en stock al costo de su compra y repuestos por su promedio", () => {
    const v = stockValuation(
      [
        { cost: { cents: 290000, currency: "USD", rateE4: 69600 } }, // Bs 20.184
        { cost: { cents: 360000, currency: "USD", rateE4: 69600 } }, // Bs 25.056
        { cost: null }, // sin compra: no suma
      ],
      [
        { stock: 3, avgCostBobCents: 85000, avgCostUsdCents: 12057 },
        { stock: 0, avgCostBobCents: 99999, avgCostUsdCents: 99999 },
      ],
    );
    expect(v.motores).toEqual({ cantidad: 3, bobCents: 4524000, usdCents: 650000 });
    expect(v.repuestos).toEqual({ unidades: 3, bobCents: 255000, usdCents: 36171 });
    expect(v.total).toEqual({ bobCents: 4779000, usdCents: 686171 });
  });
});

describe("serie mensual", () => {
  it("agrupa por mes de La Paz y completa con ceros", () => {
    const serie = monthlySeries(
      ["2026-09", "2026-10", "2026-11"],
      [
        { date: new Date("2026-11-20T20:00:00Z"), bobCents: 1000 },
        { date: new Date("2026-11-21T20:00:00Z"), bobCents: 500 },
      ],
      // 1 de noviembre 03:00 UTC = 31 de octubre 23:00 en La Paz
      [{ date: new Date("2026-11-01T03:00:00Z"), bobCents: 700 }],
    );
    expect(serie).toEqual([
      { mes: "2026-09", ventasBobCents: 0, comprasBobCents: 0 },
      { mes: "2026-10", ventasBobCents: 0, comprasBobCents: 700 },
      { mes: "2026-11", ventasBobCents: 1500, comprasBobCents: 0 },
    ]);
  });
});
