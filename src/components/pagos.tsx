"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { centsOrNull, rateOrNull } from "@/components/campos-operacion";
import { PAYMENT_LABEL } from "@/lib/labels";
import { convertCents, formatMoney, formatRate, type Currency } from "@/lib/money/money";
import type { Result } from "@/lib/result";

export type PagoVista = {
  id: string;
  fecha: string; // dd/mm/aaaa
  moneda: Currency;
  tcE4: number;
  montoCents: number;
  aplicadoCents: number;
  metodo: string;
  notas: string | null;
  anulado: boolean;
  motivo: string | null;
  registradoPor: string;
};

/**
 * Pagos de una venta (cobros) o de una compra (pagos al proveedor): lista,
 * saldo y formulario. Un pago puede hacerse en otra moneda con su propio TC.
 */
export function Pagos({
  opId,
  que,
  opMoneda,
  opTcE4,
  totalCents,
  saldoCents,
  pagos,
  hoy,
  puedeRegistrar,
  puedeAnular,
  registrar,
  anular,
}: {
  opId: string;
  que: "venta" | "compra";
  opMoneda: Currency;
  opTcE4: number;
  totalCents: number;
  saldoCents: number;
  pagos: PagoVista[];
  hoy: string;
  puedeRegistrar: boolean;
  puedeAnular: boolean;
  registrar: (opId: string, raw: unknown) => Promise<Result<{ saldoCents: number }>>;
  anular: (paymentId: string, motivo: string) => Promise<Result<null>>;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({ fecha: hoy, moneda: opMoneda as Currency, tc: formatRate(opTcE4), monto: "", metodo: "EFECTIVO", notas: "" });
  const [error, setError] = useState<string | null>(null);
  const [anulando, setAnulando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [pending, startTransition] = useTransition();

  const rate = rateOrNull(form.tc);
  const monto = centsOrNull(form.monto);
  const aplicado = (() => {
    if (!rate || !monto) return null;
    try {
      return convertCents(monto, form.moneda, opMoneda, rate);
    } catch {
      return null; // monto fuera de rango: el servidor dará el mensaje al guardar
    }
  })();

  function pagarTodo() {
    if (!rate) return setError("Escriba primero el tipo de cambio.");
    const cents = convertCents(saldoCents, opMoneda, form.moneda, rate);
    // Texto a partir de centavos enteros, sin pasar por float.
    setForm((f) => ({ ...f, monto: `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, "0")}` }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await registrar(opId, form);
      if (!res.ok) return setError(res.error);
      setAbierto(false);
      setForm((f) => ({ ...f, monto: "", notas: "" }));
      router.refresh();
    });
  }

  function onAnular(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await anular(id, motivo);
      if (!res.ok) return setError(res.error);
      setAnulando(null);
      setMotivo("");
      router.refresh();
    });
  }

  const pagado = totalCents - saldoCents;
  const titulo = que === "venta" ? "Cobros" : "Pagos al proveedor";

  return (
    <section aria-labelledby={`pagos-${opId}`} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={`pagos-${opId}`} className="text-xl font-semibold">
          {titulo}
        </h2>
        <p className="text-right">
          <span className="block text-sm text-tinta-suave">
            {que === "venta" ? "Cobrado" : "Pagado"}: {formatMoney(pagado, opMoneda)}
          </span>
          <span className={`cifra text-lg font-semibold ${saldoCents > 0 ? "text-alerta" : "text-ok"}`}>
            {saldoCents > 0 ? `Saldo: ${formatMoney(saldoCents, opMoneda)}` : "Pagada por completo"}
          </span>
        </p>
      </div>

      {pagos.length > 0 && (
        <div className="caja overflow-x-auto" role="region" aria-label={titulo} tabIndex={0}>
          <table className="tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Forma</th>
                <th className="num">Monto</th>
                <th className="num">TC</th>
                <th className="num">Aplicado</th>
                <th>Registró</th>
                {puedeAnular && <th />}
              </tr>
            </thead>
            <tbody>
              {pagos.map((p) => (
                <tr key={p.id} className={p.anulado ? "text-tinta-suave line-through decoration-1" : ""}>
                  <td className="cifra">{p.fecha}</td>
                  <td>
                    {PAYMENT_LABEL[p.metodo] ?? p.metodo}
                    {p.notas && <span className="block text-xs text-tinta-suave">{p.notas}</span>}
                    {p.anulado && <span className="block text-xs no-underline">Anulado: {p.motivo}</span>}
                  </td>
                  <td className="num">{formatMoney(p.montoCents, p.moneda)}</td>
                  <td className="num">{formatRate(p.tcE4)}</td>
                  <td className="num">{formatMoney(p.aplicadoCents, opMoneda)}</td>
                  <td className="text-sm">{p.registradoPor}</td>
                  {puedeAnular && (
                    <td>
                      {!p.anulado &&
                        (anulando === p.id ? (
                          <span className="flex flex-col gap-1">
                            <input
                              className="campo min-h-9 text-sm"
                              placeholder="Motivo"
                              value={motivo}
                              onChange={(e) => setMotivo(e.target.value)}
                              aria-label="Motivo de la anulación del pago"
                            />
                            <span className="flex gap-1">
                              <button type="button" className="boton boton-peligro min-h-9 px-2 text-sm" disabled={pending || !motivo.trim()} onClick={() => onAnular(p.id)}>
                                Anular
                              </button>
                              <button type="button" className="boton boton-linea min-h-9 px-2 text-sm" onClick={() => setAnulando(null)}>
                                No
                              </button>
                            </span>
                          </span>
                        ) : (
                          <button type="button" className="boton boton-linea min-h-9 px-2 text-sm" onClick={() => setAnulando(p.id)}>
                            Anular
                          </button>
                        ))}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {puedeRegistrar && saldoCents > 0 && !abierto && (
        <button type="button" className="boton boton-acento" onClick={() => setAbierto(true)}>
          {que === "venta" ? "Registrar cobro" : "Registrar pago"}
        </button>
      )}

      {abierto && (
        <form onSubmit={onSubmit} className="caja space-y-4 p-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="etiqueta">Fecha</span>
              <input type="date" className="campo" max={hoy} value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} />
            </label>
            <label className="block">
              <span className="etiqueta">Moneda del pago</span>
              <select className="campo" value={form.moneda} onChange={(e) => setForm({ ...form, moneda: e.target.value as Currency })}>
                <option value="USD">Dólares</option>
                <option value="BOB">Bolivianos</option>
              </select>
            </label>
            <label className="block">
              <span className="etiqueta">Tipo de cambio de hoy</span>
              <input className="campo cifra" inputMode="decimal" value={form.tc} onChange={(e) => setForm({ ...form, tc: e.target.value })} aria-invalid={!rate} />
            </label>
            <label className="block">
              <span className="etiqueta">Monto ({form.moneda === "USD" ? "$us" : "Bs"})</span>
              <input className="campo cifra" inputMode="decimal" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
            </label>
            <label className="block">
              <span className="etiqueta">Forma de pago</span>
              <select className="campo" value={form.metodo} onChange={(e) => setForm({ ...form, metodo: e.target.value })}>
                {Object.entries(PAYMENT_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="etiqueta">Nota (opcional)</span>
              <input className="campo" value={form.notas} maxLength={300} onChange={(e) => setForm({ ...form, notas: e.target.value })} />
            </label>
          </div>
          <p className="text-sm text-tinta-suave" aria-live="polite">
            {aplicado !== null
              ? `Descuenta ${formatMoney(Math.min(aplicado, saldoCents), opMoneda)} del saldo de ${formatMoney(saldoCents, opMoneda)}.`
              : `Saldo pendiente: ${formatMoney(saldoCents, opMoneda)}.`}
          </p>
          {error && (
            <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-sm text-alerta">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="boton boton-acento" disabled={pending || !monto}>
              {pending ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className="boton boton-linea" onClick={pagarTodo}>
              Pagar todo el saldo
            </button>
            <button type="button" className="boton boton-linea" onClick={() => setAbierto(false)} disabled={pending}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {!abierto && error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-sm text-alerta">
          {error}
        </p>
      )}
    </section>
  );
}
