import { describe, expect, it } from "vitest";
import { buildBalances, type BalanceInput } from "./balances";

const HOY = "2026-11-28";

const ops: BalanceInput[] = [
  {
    id: "a",
    number: 1,
    date: new Date("2026-11-01T16:00:00Z"),
    dueDate: new Date("2026-11-20T16:00:00Z"), // vencida
    party: "Taller Rodríguez",
    currency: "USD",
    rateE4: 70000,
    totalCents: 650000,
    status: "REGISTRADA",
    payments: [
      { appliedCents: 200000, status: "REGISTRADA" },
      { appliedCents: 50000, status: "ANULADA" },
    ],
  },
  {
    id: "b",
    number: 2,
    date: new Date("2026-11-10T16:00:00Z"),
    dueDate: new Date("2026-12-10T16:00:00Z"),
    party: "Juan Pérez",
    currency: "BOB",
    rateE4: 69600,
    totalCents: 696000,
    status: "REGISTRADA",
    payments: [{ appliedCents: 348000, status: "REGISTRADA" }],
  },
  {
    id: "c",
    number: 3,
    date: new Date("2026-11-12T16:00:00Z"),
    dueDate: null,
    party: "Taller Rodríguez",
    currency: "BOB",
    rateE4: 69600,
    totalCents: 100000,
    status: "REGISTRADA",
    payments: [],
  },
  // pagada: no aparece
  { id: "d", number: 4, date: new Date(), dueDate: null, party: "X", currency: "BOB", rateE4: 69600, totalCents: 500, status: "REGISTRADA", payments: [{ appliedCents: 500, status: "REGISTRADA" }] },
  // anulada: no aparece aunque tenga saldo
  { id: "e", number: 5, date: new Date(), dueDate: null, party: "Y", currency: "BOB", rateE4: 69600, totalCents: 900, status: "ANULADA", payments: [] },
];

describe("saldos pendientes", () => {
  const b = buildBalances(ops, HOY);

  it("solo lista operaciones vigentes con saldo, vencidas primero", () => {
    expect(b.filas.map((f) => f.numero)).toEqual([1, 2, 3]);
    expect(b.filas[0].vencida).toBe(true);
    expect(b.filas[1].vencida).toBe(false);
  });

  it("el saldo descuenta solo los pagos vigentes y se muestra en ambas monedas con el TC de la operación", () => {
    expect(b.filas[0]).toMatchObject({ pagadoCents: 200000, saldoCents: 450000, saldoUsdCents: 450000, saldoBobCents: 3150000 });
    expect(b.filas[1]).toMatchObject({ saldoCents: 348000, saldoBobCents: 348000, saldoUsdCents: 50000 });
  });

  it("totaliza en ambas monedas y por persona", () => {
    expect(b.total).toEqual({ bobCents: 3150000 + 348000 + 100000, usdCents: 450000 + 50000 + 14368, cantidad: 3 });
    expect(b.porPersona[0]).toMatchObject({ nombre: "Taller Rodríguez", cantidad: 2, saldoBobCents: 3150000 + 100000, vencidas: 1 });
    expect(b.porPersona[1]).toMatchObject({ nombre: "Juan Pérez", cantidad: 1 });
  });

  it("sin pendientes da ceros", () => {
    expect(buildBalances([], HOY).total).toEqual({ bobCents: 0, usdCents: 0, cantidad: 0 });
  });
});
