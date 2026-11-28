"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CamposOperacion, ResumenTotal, subtotalOrNull, type Cabecera } from "@/components/campos-operacion";
import { formatMoney } from "@/lib/money/money";
import { crearCotizacion } from "../actions";

type LineaMotor = { key: number; kind: "MOTOR"; engineId: string; precio: string; garantia: string };
type LineaRepuesto = { key: number; kind: "REPUESTO"; sparePartId: string; cantidad: string; precio: string; garantia: string };
type Linea = LineaMotor | LineaRepuesto;

const OTRO = "__otro__";
let nextKey = 1;

export function FormularioCotizacion({
  clientes,
  motores,
  repuestos,
  hoy,
  validaHasta,
  garantiaSugerida,
  tcSugerido,
}: {
  clientes: { id: string; name: string; ciNit: string | null }[];
  motores: { id: string; serialNumber: string; code: string; brand: string; model: string; year: number | null }[];
  repuestos: { id: string; sku: string; name: string; stock: number }[];
  hoy: string;
  validaHasta: string;
  garantiaSugerida: number;
  tcSugerido: string;
}) {
  const router = useRouter();
  const [cliente, setCliente] = useState("");
  const [prospecto, setProspecto] = useState({ nombre: "", telefono: "" });
  const [cabecera, setCabecera] = useState<Cabecera>({ fecha: hoy, moneda: "USD", tc: tcSugerido });
  const [vence, setVence] = useState(validaHasta);
  const [notas, setNotas] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const subtotales = lineas.map((l) => subtotalOrNull(l.kind === "MOTOR" ? 1 : l.cantidad, l.precio));
  const total = subtotales.reduce<number>((a, s) => a + (s ?? 0), 0);
  const incompleto = subtotales.some((s) => s === null);
  const usados = new Set(lineas.flatMap((l) => (l.kind === "MOTOR" && l.engineId ? [l.engineId] : [])));
  const update = (key: number, patch: Partial<LineaMotor> | Partial<LineaRepuesto>) =>
    setLineas((ls) => ls.map((l) => (l.key === key ? ({ ...l, ...patch } as Linea) : l)));
  const simbolo = cabecera.moneda === "USD" ? "$us" : "Bs";

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      customerId: cliente && cliente !== OTRO ? cliente : undefined,
      nombre: cliente === OTRO ? prospecto.nombre : undefined,
      telefono: cliente === OTRO ? prospecto.telefono : undefined,
      fecha: cabecera.fecha,
      validaHasta: vence,
      moneda: cabecera.moneda,
      tc: cabecera.tc,
      notas,
      lineas: lineas.map((l) =>
        l.kind === "MOTOR"
          ? { kind: l.kind, engineId: l.engineId, precio: l.precio, garantia: l.garantia }
          : { kind: l.kind, sparePartId: l.sparePartId, cantidad: l.cantidad, precio: l.precio, garantia: l.garantia },
      ),
    };
    startTransition(async () => {
      const res = await crearCotizacion(payload);
      if (!res.ok) return setError(res.error);
      router.push(`/cotizaciones/${res.data.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <section className="caja space-y-4 p-5" aria-labelledby="datos-cot">
        <h2 id="datos-cot" className="font-semibold">
          Para quién
        </h2>
        <label className="block">
          <span className="etiqueta">Cliente</span>
          <select className="campo" value={cliente} onChange={(e) => setCliente(e.target.value)}>
            <option value="">Elija el cliente…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.ciNit ? ` · ${c.ciNit}` : ""}
              </option>
            ))}
            <option value={OTRO}>+ Otra persona (sin registrar)</option>
          </select>
        </label>
        {cliente === OTRO && (
          <div className="grid gap-4 rounded-md bg-banco p-4 sm:grid-cols-2">
            <label className="block">
              <span className="etiqueta">Nombre</span>
              <input className="campo" value={prospecto.nombre} onChange={(e) => setProspecto({ ...prospecto, nombre: e.target.value })} />
            </label>
            <label className="block">
              <span className="etiqueta">Teléfono / WhatsApp (opcional)</span>
              <input
                className="campo"
                inputMode="tel"
                value={prospecto.telefono}
                onChange={(e) => setProspecto({ ...prospecto, telefono: e.target.value })}
              />
            </label>
          </div>
        )}
        <CamposOperacion valor={cabecera} onChange={setCabecera} hoy={hoy} tcSugerido={tcSugerido} />
        <label className="block sm:max-w-xs">
          <span className="etiqueta">Vale hasta</span>
          <input type="date" className="campo" min={cabecera.fecha} value={vence} onChange={(e) => setVence(e.target.value)} />
        </label>
      </section>

      <section className="space-y-4" aria-labelledby="lineas-cot">
        <h2 id="lineas-cot" className="font-semibold">
          Qué se cotiza
        </h2>
        {lineas.length === 0 && <p className="text-tinta-suave">Agregue motores y repuestos.</p>}
        {lineas.map((l, i) => (
          <fieldset key={l.key} className="caja space-y-4 p-5">
            <legend className="sr-only">Línea {i + 1}</legend>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{l.kind === "MOTOR" ? "Motor" : "Repuesto"}</span>
              <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => setLineas((ls) => ls.filter((x) => x.key !== l.key))}>
                Quitar
              </button>
            </div>
            {l.kind === "MOTOR" ? (
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                <label className="block">
                  <span className="etiqueta">Motor en stock</span>
                  <select className="campo" value={l.engineId} onChange={(e) => update(l.key, { engineId: e.target.value })}>
                    <option value="">Elija el motor…</option>
                    {motores
                      .filter((m) => m.id === l.engineId || !usados.has(m.id))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand} {m.code} · {m.model}
                          {m.year ? ` ${m.year}` : ""} · n.º {m.serialNumber}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block">
                  <span className="etiqueta">Precio ({simbolo})</span>
                  <input className="campo cifra" inputMode="decimal" value={l.precio} onChange={(e) => update(l.key, { precio: e.target.value })} />
                </label>
                <label className="block">
                  <span className="etiqueta">Garantía (días)</span>
                  <input className="campo cifra" inputMode="numeric" value={l.garantia} onChange={(e) => update(l.key, { garantia: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[2fr_0.7fr_1fr_1fr]">
                <label className="block">
                  <span className="etiqueta">Repuesto</span>
                  <select className="campo" value={l.sparePartId} onChange={(e) => update(l.key, { sparePartId: e.target.value })}>
                    <option value="">Elija el repuesto…</option>
                    {repuestos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.sku} · {r.name} (hay {r.stock})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="etiqueta">Cantidad</span>
                  <input className="campo cifra" inputMode="numeric" value={l.cantidad} onChange={(e) => update(l.key, { cantidad: e.target.value })} />
                </label>
                <label className="block">
                  <span className="etiqueta">Precio unit. ({simbolo})</span>
                  <input className="campo cifra" inputMode="decimal" value={l.precio} onChange={(e) => update(l.key, { precio: e.target.value })} />
                </label>
                <label className="block">
                  <span className="etiqueta">Garantía (días, opc.)</span>
                  <input className="campo cifra" inputMode="numeric" value={l.garantia} onChange={(e) => update(l.key, { garantia: e.target.value })} />
                </label>
              </div>
            )}
            {l.kind === "REPUESTO" && subtotales[i] !== null && l.cantidad !== "1" && (
              <p className="cifra text-right text-sm text-tinta-suave">Subtotal: {formatMoney(subtotales[i]!, cabecera.moneda)}</p>
            )}
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="boton boton-linea"
            disabled={usados.size >= motores.length}
            onClick={() => setLineas((ls) => [...ls, { key: nextKey++, kind: "MOTOR", engineId: "", precio: "", garantia: String(garantiaSugerida || "") }])}
          >
            + Motor
          </button>
          <button
            type="button"
            className="boton boton-linea"
            onClick={() => setLineas((ls) => [...ls, { key: nextKey++, kind: "REPUESTO", sparePartId: "", cantidad: "1", precio: "", garantia: "" }])}
          >
            + Repuesto
          </button>
        </div>
      </section>

      <label className="block">
        <span className="etiqueta">Notas para el cliente (opcional)</span>
        <textarea className="campo" rows={2} maxLength={500} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>

      <ResumenTotal totalCents={total} cabecera={cabecera} incompleto={incompleto} />

      {error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-alerta">
          {error}
        </p>
      )}
      <button type="submit" className="boton boton-acento w-full sm:w-auto" disabled={pending || lineas.length === 0}>
        {pending ? "Guardando…" : "Guardar cotización"}
      </button>
    </form>
  );
}
