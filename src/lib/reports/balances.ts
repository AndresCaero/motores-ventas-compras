/**
 * Saldos pendientes de ventas (por cobrar) o compras (por pagar). Puro.
 * El saldo se lleva en la moneda de la operación y se muestra en Bs y USD con
 * el TC de la operación (ADR-0002, ADR-0003).
 */
import { formatDateBo } from "@/lib/fechas";
import { sumCents, toBothCurrencies, type Currency } from "@/lib/money/money";
import { balanceCents, isOverdue } from "@/lib/operations/rules";

export type BalanceInput = {
  id: string;
  number: number;
  date: Date;
  dueDate: Date | null;
  party: string;
  currency: Currency;
  rateE4: number;
  totalCents: number;
  status: string;
  payments: { appliedCents: number; status: string }[];
};

export type BalanceRow = {
  id: string;
  numero: number;
  fecha: Date;
  vence: Date | null;
  nombre: string;
  moneda: Currency;
  tcE4: number;
  totalCents: number;
  pagadoCents: number;
  saldoCents: number;
  saldoBobCents: number;
  saldoUsdCents: number;
  vencida: boolean;
};

export type Balances = {
  filas: BalanceRow[];
  total: { bobCents: number; usdCents: number; cantidad: number };
  porPersona: { nombre: string; cantidad: number; vencidas: number; saldoBobCents: number; saldoUsdCents: number }[];
};

export function buildBalances(ops: BalanceInput[], today: string): Balances {
  const filas: BalanceRow[] = ops
    .filter((o) => o.status !== "ANULADA")
    .map((o) => {
      const saldoCents = balanceCents(o.totalCents, o.payments);
      const both = toBothCurrencies({ cents: Math.max(saldoCents, 0), currency: o.currency }, o.rateE4);
      return {
        id: o.id,
        numero: o.number,
        fecha: o.date,
        vence: o.dueDate,
        nombre: o.party,
        moneda: o.currency,
        tcE4: o.rateE4,
        totalCents: o.totalCents,
        pagadoCents: o.totalCents - saldoCents,
        saldoCents,
        saldoBobCents: both.bobCents,
        saldoUsdCents: both.usdCents,
        vencida: isOverdue(o.dueDate, saldoCents, today),
      };
    })
    .filter((f) => f.saldoCents > 0)
    .sort((a, b) => {
      if (a.vencida !== b.vencida) return a.vencida ? -1 : 1;
      const da = a.vence?.getTime() ?? Number.POSITIVE_INFINITY;
      const db = b.vence?.getTime() ?? Number.POSITIVE_INFINITY;
      return da !== db ? da - db : a.fecha.getTime() - b.fecha.getTime();
    });

  const personas = new Map<string, Balances["porPersona"][number]>();
  for (const f of filas) {
    const p = personas.get(f.nombre) ?? { nombre: f.nombre, cantidad: 0, vencidas: 0, saldoBobCents: 0, saldoUsdCents: 0 };
    p.cantidad += 1;
    p.vencidas += f.vencida ? 1 : 0;
    p.saldoBobCents += f.saldoBobCents;
    p.saldoUsdCents += f.saldoUsdCents;
    personas.set(f.nombre, p);
  }

  return {
    filas,
    total: {
      bobCents: sumCents(filas.map((f) => f.saldoBobCents)),
      usdCents: sumCents(filas.map((f) => f.saldoUsdCents)),
      cantidad: filas.length,
    },
    porPersona: [...personas.values()].sort((a, b) => b.saldoBobCents - a.saldoBobCents),
  };
}

/** "10/12/2026" o "sin fecha" */
export const formatDue = (d: Date | null) => (d ? formatDateBo(d) : "sin fecha");
