"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CamposCondicion,
  CamposOperacion,
  ResumenTotal,
  centsOrNull,
  rateOrNull,
  subtotalOrNull,
  type Cabecera,
  type Condicion,
} from "@/components/campos-operacion";
import { CONDITION_LABEL, EXTRA_LABEL, FUEL_LABEL, PAYMENT_LABEL } from "@/lib/labels";
import { convertCents, formatMoney, type Currency } from "@/lib/money/money";

type Extra = { key: number; tipo: string; descripcion: string; moneda: Currency; tc: string; monto: string };
import { registrarCompra } from "../actions";

type Motor = {
  serialNumber: string;
  code: string;
  brand: string;
  model: string;
  displacementCc: string;
  fuel: string;
  year: string;
  compatibleVehicles: string;
  condition: string;
  notes: string;
};
type LineaMotor = { key: number; kind: "MOTOR"; costo: string; motor: Motor };
type LineaRepuesto = {
  key: number;
  kind: "REPUESTO";
  cantidad: string;
  costo: string;
  sparePartId: string; // "" = sin elegir, "__nuevo__" = repuesto nuevo
  nuevo: { sku: string; name: string; brand: string; compatibleWith: string; minStock: string };
};
type Linea = LineaMotor | LineaRepuesto;

const NUEVO = "__nuevo__";
let nextKey = 1;

const motorVacio = (): LineaMotor => ({
  key: nextKey++,
  kind: "MOTOR",
  costo: "",
  motor: { serialNumber: "", code: "", brand: "", model: "", displacementCc: "", fuel: "DIESEL", year: "", compatibleVehicles: "", condition: "USADO", notes: "" },
});
const repuestoVacio = (): LineaRepuesto => ({
  key: nextKey++,
  kind: "REPUESTO",
  cantidad: "1",
  costo: "",
  sparePartId: "",
  nuevo: { sku: "", name: "", brand: "", compatibleWith: "", minStock: "" },
});

export function FormularioCompra({
  proveedores,
  repuestos,
  hoy,
  tcSugerido,
}: {
  proveedores: { id: string; name: string }[];
  repuestos: { id: string; sku: string; name: string; stock: number }[];
  hoy: string;
  tcSugerido: string;
}) {
  const router = useRouter();
  const [proveedor, setProveedor] = useState("");
  const [cabecera, setCabecera] = useState<Cabecera>({ fecha: hoy, moneda: "USD", tc: tcSugerido });
  const [notas, setNotas] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [extras, setExtras] = useState<Extra[]>([]);
  const [condicion, setCondicion] = useState<Condicion>({ condicion: "CONTADO", vence: "", anticipo: "" });
  const [formaPago, setFormaPago] = useState("TRANSFERENCIA");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const subtotales = lineas.map((l) => subtotalOrNull(l.kind === "MOTOR" ? 1 : l.cantidad, l.costo));
  const total = subtotales.reduce<number>((a, s) => a + (s ?? 0), 0);
  const incompleto = subtotales.some((s) => s === null);
  // Costos extra llevados a la moneda de la compra (cada uno con su TC), solo para mostrar.
  const extrasEnMoneda = extras.reduce<number | null>((acc, x) => {
    const c = centsOrNull(x.monto);
    const r = rateOrNull(x.tc);
    if (acc === null || c === null || r === null) return null;
    return acc + convertCents(c, x.moneda, cabecera.moneda, r);
  }, 0);
  const updateExtra = (key: number, patch: Partial<Extra>) => setExtras((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const update = (key: number, fn: (l: Linea) => Linea) => setLineas((ls) => ls.map((l) => (l.key === key ? fn(l) : l)));
  const remove = (key: number) => setLineas((ls) => ls.filter((l) => l.key !== key));

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      supplierId: proveedor,
      fecha: cabecera.fecha,
      moneda: cabecera.moneda,
      tc: cabecera.tc,
      notas,
      condicion: condicion.condicion,
      vence: condicion.condicion === "CREDITO" ? condicion.vence : "",
      anticipo: condicion.condicion === "CREDITO" ? condicion.anticipo : "",
      formaPago,
      extras: extras.map((x) => ({ tipo: x.tipo, descripcion: x.descripcion, moneda: x.moneda, tc: x.tc, monto: x.monto })),
      lineas: lineas.map((l) =>
        l.kind === "MOTOR"
          ? { kind: l.kind, costo: l.costo, motor: l.motor }
          : {
              kind: l.kind,
              cantidad: l.cantidad,
              costo: l.costo,
              sparePartId: l.sparePartId && l.sparePartId !== NUEVO ? l.sparePartId : undefined,
              nuevo: l.sparePartId === NUEVO ? l.nuevo : undefined,
            },
      ),
    };
    startTransition(async () => {
      const res = await registrarCompra(payload);
      if (!res.ok) return setError(res.error);
      router.push(`/compras/${res.data.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      <section className="caja space-y-4 p-5" aria-labelledby="datos-compra">
        <h2 id="datos-compra" className="font-semibold">
          Datos de la compra
        </h2>
        <label className="block">
          <span className="etiqueta">Proveedor</span>
          <select className="campo" value={proveedor} onChange={(e) => setProveedor(e.target.value)} required>
            <option value="">Elija el proveedor…</option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <CamposOperacion valor={cabecera} onChange={setCabecera} hoy={hoy} tcSugerido={tcSugerido} />
      </section>

      <section className="space-y-4" aria-labelledby="lineas-compra">
        <h2 id="lineas-compra" className="font-semibold">
          Qué se compró
        </h2>
        {lineas.length === 0 && <p className="text-tinta-suave">Agregue los motores y repuestos de esta compra.</p>}

        {lineas.map((l, i) =>
          l.kind === "MOTOR" ? (
            <fieldset key={l.key} className="caja space-y-4 p-5">
              <legend className="sr-only">Motor {i + 1}</legend>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Motor</span>
                <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => remove(l.key)}>
                  Quitar
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Campo label="Número de motor" value={l.motor.serialNumber} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, serialNumber: v } }))} required />
                <Campo label="Código (p. ej. 1KD-FTV)" value={l.motor.code} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, code: v } }))} required />
                <Campo label="Marca" value={l.motor.brand} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, brand: v } }))} required />
                <Campo label="Modelo" value={l.motor.model} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, model: v } }))} required />
                <Campo label="Cilindrada (cm³)" inputMode="numeric" value={l.motor.displacementCc} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, displacementCc: v } }))} />
                <Campo label="Año" inputMode="numeric" value={l.motor.year} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, year: v } }))} />
                <Selector label="Combustible" value={l.motor.fuel} options={FUEL_LABEL} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, fuel: v } }))} />
                <Selector label="Estado" value={l.motor.condition} options={CONDITION_LABEL} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, condition: v } }))} />
              </div>
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                <Campo label="Vehículos compatibles" value={l.motor.compatibleVehicles} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaMotor), motor: { ...(x as LineaMotor).motor, compatibleVehicles: v } }))} />
                <Campo label={`Costo (${cabecera.moneda === "USD" ? "$us" : "Bs"})`} inputMode="decimal" value={l.costo} onChange={(v) => update(l.key, (x) => ({ ...x, costo: v }))} required cifra />
              </div>
            </fieldset>
          ) : (
            <fieldset key={l.key} className="caja space-y-4 p-5">
              <legend className="sr-only">Repuesto {i + 1}</legend>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Repuesto</span>
                <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => remove(l.key)}>
                  Quitar
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                <label>
                  <span className="etiqueta">Repuesto</span>
                  <select
                    className="campo"
                    value={l.sparePartId}
                    onChange={(e) => update(l.key, (x) => ({ ...(x as LineaRepuesto), sparePartId: e.target.value }))}
                    required
                  >
                    <option value="">Elija el repuesto…</option>
                    {repuestos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.sku} · {r.name} (stock {r.stock})
                      </option>
                    ))}
                    <option value={NUEVO}>+ Repuesto nuevo (no está en la lista)</option>
                  </select>
                </label>
                <Campo label="Cantidad" inputMode="numeric" value={l.cantidad} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaRepuesto), cantidad: v }))} required cifra />
                <Campo label={`Costo unitario (${cabecera.moneda === "USD" ? "$us" : "Bs"})`} inputMode="decimal" value={l.costo} onChange={(v) => update(l.key, (x) => ({ ...x, costo: v }))} required cifra />
              </div>
              {l.sparePartId === NUEVO && (
                <div className="grid gap-4 rounded-md bg-banco p-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Campo label="Código" value={l.nuevo.sku} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaRepuesto), nuevo: { ...(x as LineaRepuesto).nuevo, sku: v } }))} required />
                  <Campo label="Nombre" value={l.nuevo.name} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaRepuesto), nuevo: { ...(x as LineaRepuesto).nuevo, name: v } }))} required />
                  <Campo label="Marca" value={l.nuevo.brand} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaRepuesto), nuevo: { ...(x as LineaRepuesto).nuevo, brand: v } }))} />
                  <Campo label="Stock mínimo" inputMode="numeric" value={l.nuevo.minStock} onChange={(v) => update(l.key, (x) => ({ ...(x as LineaRepuesto), nuevo: { ...(x as LineaRepuesto).nuevo, minStock: v } }))} />
                </div>
              )}
              {subtotales[i] !== null && l.cantidad !== "1" && (
                <p className="cifra text-right text-sm text-tinta-suave">Subtotal: {formatMoney(subtotales[i]!, cabecera.moneda)}</p>
              )}
            </fieldset>
          ),
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" className="boton boton-linea" onClick={() => setLineas((ls) => [...ls, motorVacio()])}>
            + Motor
          </button>
          <button type="button" className="boton boton-linea" onClick={() => setLineas((ls) => [...ls, repuestoVacio()])}>
            + Repuesto
          </button>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="extras-compra">
        <div>
          <h2 id="extras-compra" className="font-semibold">
            Costos adicionales (flete, aduana, transporte)
          </h2>
          <p className="text-sm text-tinta-suave">
            Se reparten entre los motores y repuestos según el valor de cada línea y entran a su costo. Cada uno con su moneda y su tipo
            de cambio.
          </p>
        </div>
        {extras.map((x) => (
          <fieldset key={x.key} className="caja grid gap-4 p-5 sm:grid-cols-[1fr_1.4fr_0.8fr_0.8fr_1fr_auto] sm:items-end">
            <legend className="sr-only">Costo adicional</legend>
            <label className="block">
              <span className="etiqueta">Tipo</span>
              <select className="campo" value={x.tipo} onChange={(e) => updateExtra(x.key, { tipo: e.target.value })}>
                {Object.entries(EXTRA_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="etiqueta">Detalle (opcional)</span>
              <input className="campo" value={x.descripcion} maxLength={120} onChange={(e) => updateExtra(x.key, { descripcion: e.target.value })} />
            </label>
            <label className="block">
              <span className="etiqueta">Moneda</span>
              <select className="campo" value={x.moneda} onChange={(e) => updateExtra(x.key, { moneda: e.target.value as Currency })}>
                <option value="BOB">Bs</option>
                <option value="USD">$us</option>
              </select>
            </label>
            <label className="block">
              <span className="etiqueta">TC</span>
              <input className="campo cifra" inputMode="decimal" value={x.tc} onChange={(e) => updateExtra(x.key, { tc: e.target.value })} />
            </label>
            <label className="block">
              <span className="etiqueta">Monto</span>
              <input className="campo cifra" inputMode="decimal" value={x.monto} onChange={(e) => updateExtra(x.key, { monto: e.target.value })} />
            </label>
            <button type="button" className="boton boton-linea min-h-11 px-3 text-sm" onClick={() => setExtras((xs) => xs.filter((y) => y.key !== x.key))}>
              Quitar
            </button>
          </fieldset>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="boton boton-linea"
            onClick={() => setExtras((xs) => [...xs, { key: nextKey++, tipo: "FLETE", descripcion: "", moneda: "BOB", tc: cabecera.tc, monto: "" }])}
          >
            + Costo adicional
          </button>
          {extras.length > 0 && (
            <span className="cifra text-sm text-tinta-suave" aria-live="polite">
              {extrasEnMoneda === null ? "Revise los montos y tipos de cambio." : `Total adicional ≈ ${formatMoney(extrasEnMoneda, cabecera.moneda)}`}
            </span>
          )}
        </div>
      </section>

      <section className="caja space-y-4 p-5" aria-labelledby="pago-compra">
        <h2 id="pago-compra" className="font-semibold">
          Pago al proveedor
        </h2>
        <CamposCondicion valor={condicion} onChange={setCondicion} moneda={cabecera.moneda} hoy={hoy} totalCents={total} />
        <label className="block sm:max-w-xs">
          <span className="etiqueta">{condicion.condicion === "CONTADO" ? "Forma de pago" : "Forma de pago del anticipo"}</span>
          <select className="campo" value={formaPago} onChange={(e) => setFormaPago(e.target.value)}>
            {Object.entries(PAYMENT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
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
        {pending ? "Guardando…" : "Registrar compra"}
      </button>
    </form>
  );
}

function Campo({
  label,
  value,
  onChange,
  required,
  inputMode,
  cifra,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  inputMode?: "numeric" | "decimal";
  cifra?: boolean;
}) {
  return (
    <label className="block">
      <span className="etiqueta">
        {label}
        {required ? "" : " (opcional)"}
      </span>
      <input
        className={`campo ${cifra ? "cifra" : ""}`}
        value={value}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      />
    </label>
  );
}

function Selector({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      <span className="etiqueta">{label}</span>
      <select className="campo" value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
