"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CamposCondicion,
  CamposOperacion,
  ResumenTotal,
  subtotalOrNull,
  type Cabecera,
  type Condicion,
} from "@/components/campos-operacion";
import { PAYMENT_LABEL } from "@/lib/labels";
import { formatMoney } from "@/lib/money/money";
import { registrarVenta } from "../actions";

type LineaMotor = { key: number; kind: "MOTOR"; engineId: string; precio: string; garantia: string };
type LineaRepuesto = { key: number; kind: "REPUESTO"; sparePartId: string; cantidad: string; precio: string; garantia: string };

/** Datos para precargar la venta desde una cotización. */
export type InicialVenta = {
  cotizacionId: string;
  numero: number;
  customerId: string | null;
  prospecto: { nombre: string; telefono: string };
  moneda: "BOB" | "USD";
  tc: string;
  lineas: (
    | { kind: "MOTOR"; engineId: string; precio: string; garantia: string }
    | { kind: "REPUESTO"; sparePartId: string; cantidad: string; precio: string; garantia: string }
  )[];
};
type Linea = LineaMotor | LineaRepuesto;

const NUEVO = "__nuevo__";
let nextKey = 1;

export function FormularioVenta({
  clientes,
  motores,
  repuestos,
  hoy,
  tcSugerido,
  garantiaSugerida,
  inicial,
}: {
  clientes: { id: string; name: string; ciNit: string | null }[];
  motores: { id: string; serialNumber: string; code: string; brand: string; model: string; year: number | null }[];
  repuestos: { id: string; sku: string; name: string; stock: number }[];
  hoy: string;
  tcSugerido: string;
  garantiaSugerida: number;
  inicial?: InicialVenta | null;
}) {
  const router = useRouter();
  const [cliente, setCliente] = useState(inicial ? (inicial.customerId ?? NUEVO) : "");
  const [nuevoCliente, setNuevoCliente] = useState({
    name: inicial && !inicial.customerId ? inicial.prospecto.nombre : "",
    ciNit: "",
    phone: inicial && !inicial.customerId ? inicial.prospecto.telefono : "",
    city: "",
  });
  const [cabecera, setCabecera] = useState<Cabecera>({ fecha: hoy, moneda: inicial?.moneda ?? "USD", tc: inicial?.tc ?? tcSugerido });
  const [formaPago, setFormaPago] = useState("EFECTIVO");
  const [condicion, setCondicion] = useState<Condicion>({ condicion: "CONTADO", vence: "", anticipo: "" });
  const [notas, setNotas] = useState("");
  const [lineas, setLineas] = useState<Linea[]>(() => (inicial?.lineas ?? []).map((l) => ({ ...l, key: nextKey++ }) as Linea));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const subtotales = lineas.map((l) => subtotalOrNull(l.kind === "MOTOR" ? 1 : l.cantidad, l.precio));
  const total = subtotales.reduce<number>((a, s) => a + (s ?? 0), 0);
  const incompleto = subtotales.some((s) => s === null);
  const motoresUsados = new Set(lineas.flatMap((l) => (l.kind === "MOTOR" && l.engineId ? [l.engineId] : [])));

  const update = (key: number, patch: Partial<LineaMotor> | Partial<LineaRepuesto>) =>
    setLineas((ls) => ls.map((l) => (l.key === key ? ({ ...l, ...patch } as Linea) : l)));
  const remove = (key: number) => setLineas((ls) => ls.filter((l) => l.key !== key));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      customerId: cliente && cliente !== NUEVO ? cliente : undefined,
      nuevoCliente: cliente === NUEVO ? nuevoCliente : undefined,
      fecha: cabecera.fecha,
      moneda: cabecera.moneda,
      tc: cabecera.tc,
      formaPago,
      notas,
      cotizacionId: inicial?.cotizacionId,
      condicion: condicion.condicion,
      vence: condicion.condicion === "CREDITO" ? condicion.vence : "",
      anticipo: condicion.condicion === "CREDITO" ? condicion.anticipo : "",
      lineas: lineas.map((l) =>
        l.kind === "MOTOR"
          ? { kind: l.kind, engineId: l.engineId, precio: l.precio, garantia: l.garantia }
          : { kind: l.kind, sparePartId: l.sparePartId, cantidad: l.cantidad, precio: l.precio, garantia: l.garantia },
      ),
    };
    startTransition(async () => {
      const res = await registrarVenta(payload);
      if (!res.ok) return setError(res.error);
      router.push(`/ventas/${res.data.id}`);
    });
  }

  const simbolo = cabecera.moneda === "USD" ? "$us" : "Bs";

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {inicial && (
        <p role="status" className="rounded-md bg-aceite-claro px-3 py-2 text-sm text-aceite-oscuro">
          Venta desde la cotización P-{inicial.numero}: revise precios, tipo de cambio de hoy y condición de pago antes de registrar.
        </p>
      )}
      <section className="caja space-y-4 p-5" aria-labelledby="datos-venta">
        <h2 id="datos-venta" className="font-semibold">
          Datos de la venta
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="etiqueta">Cliente</span>
            <select className="campo" value={cliente} onChange={(e) => setCliente(e.target.value)} required>
              <option value="">Elija el cliente…</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.ciNit ? ` · ${c.ciNit}` : ""}
                </option>
              ))}
              <option value={NUEVO}>+ Cliente nuevo</option>
            </select>
          </label>
          <label className="block">
            <span className="etiqueta">Forma de pago</span>
            <select className="campo" value={formaPago} onChange={(e) => setFormaPago(e.target.value)}>
              {Object.entries(PAYMENT_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        {cliente === NUEVO && (
          <div className="grid gap-4 rounded-md bg-banco p-4 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["name", "Nombre", true],
                ["ciNit", "CI o NIT", false],
                ["phone", "Teléfono", false],
                ["city", "Ciudad", false],
              ] as const
            ).map(([k, label, req]) => (
              <label key={k} className="block">
                <span className="etiqueta">
                  {label}
                  {req ? "" : " (opcional)"}
                </span>
                <input
                  className="campo"
                  value={nuevoCliente[k]}
                  onChange={(e) => setNuevoCliente((n) => ({ ...n, [k]: e.target.value }))}
                  required={req}
                  inputMode={k === "phone" ? "tel" : undefined}
                />
              </label>
            ))}
          </div>
        )}
        <CamposOperacion valor={cabecera} onChange={setCabecera} hoy={hoy} tcSugerido={tcSugerido} />
        <CamposCondicion valor={condicion} onChange={setCondicion} moneda={cabecera.moneda} hoy={hoy} totalCents={total} />
      </section>

      <section className="space-y-4" aria-labelledby="lineas-venta">
        <h2 id="lineas-venta" className="font-semibold">
          Qué se vende
        </h2>
        {lineas.length === 0 && <p className="text-tinta-suave">Agregue los motores y repuestos de esta venta.</p>}

        {lineas.map((l, i) => (
          <fieldset key={l.key} className="caja space-y-4 p-5">
            <legend className="sr-only">
              {l.kind === "MOTOR" ? "Motor" : "Repuesto"} {i + 1}
            </legend>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{l.kind === "MOTOR" ? "Motor" : "Repuesto"}</span>
              <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => remove(l.key)}>
                Quitar
              </button>
            </div>
            {l.kind === "MOTOR" ? (
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr_0.8fr]">
                <label className="block">
                  <span className="etiqueta">Motor en stock</span>
                  <select className="campo" value={l.engineId} onChange={(e) => update(l.key, { engineId: e.target.value })} required>
                    <option value="">Elija el motor…</option>
                    {motores
                      .filter((m) => m.id === l.engineId || !motoresUsados.has(m.id))
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand} {m.code} · {m.model}
                          {m.year ? ` ${m.year}` : ""} · n.º {m.serialNumber}
                        </option>
                      ))}
                  </select>
                  {motores.length === 0 && <span className="mt-1 block text-sm text-alerta">No hay motores en stock.</span>}
                </label>
                <label className="block">
                  <span className="etiqueta">Precio ({simbolo})</span>
                  <input className="campo cifra" inputMode="decimal" value={l.precio} onChange={(e) => update(l.key, { precio: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="etiqueta">Garantía (días)</span>
                  <input className="campo cifra" inputMode="numeric" value={l.garantia} onChange={(e) => update(l.key, { garantia: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                <label className="block">
                  <span className="etiqueta">Repuesto</span>
                  <select className="campo" value={l.sparePartId} onChange={(e) => update(l.key, { sparePartId: e.target.value })} required>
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
                  <input className="campo cifra" inputMode="numeric" value={l.cantidad} onChange={(e) => update(l.key, { cantidad: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="etiqueta">Precio unitario ({simbolo})</span>
                  <input className="campo cifra" inputMode="decimal" value={l.precio} onChange={(e) => update(l.key, { precio: e.target.value })} required />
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
            disabled={motoresUsados.size >= motores.length}
            onClick={() => setLineas((ls) => [...ls, { key: nextKey++, kind: "MOTOR", engineId: "", precio: "", garantia: String(garantiaSugerida || "") }])}
          >
            + Motor
          </button>
          <button
            type="button"
            className="boton boton-linea"
            disabled={repuestos.length === 0}
            onClick={() => setLineas((ls) => [...ls, { key: nextKey++, kind: "REPUESTO", sparePartId: "", cantidad: "1", precio: "", garantia: "" }])}
          >
            + Repuesto
          </button>
        </div>
      </section>

      <label className="block">
        <span className="etiqueta">Notas (opcional)</span>
        <textarea className="campo" rows={2} maxLength={500} value={notas} onChange={(e) => setNotas(e.target.value)} />
      </label>

      <ResumenTotal totalCents={total} cabecera={cabecera} incompleto={incompleto} />

      {error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-alerta">
          {error}
        </p>
      )}
      <button type="submit" className="boton boton-acento w-full sm:w-auto" disabled={pending || lineas.length === 0}>
        {pending ? "Guardando…" : "Registrar venta"}
      </button>
    </form>
  );
}
