"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CamposOperacion, ResumenTotal, subtotalOrNull, type Cabecera } from "@/components/campos-operacion";
import { CONDITION_LABEL, FUEL_LABEL } from "@/lib/labels";
import { formatMoney } from "@/lib/money/money";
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
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const subtotales = lineas.map((l) => subtotalOrNull(l.kind === "MOTOR" ? 1 : l.cantidad, l.costo));
  const total = subtotales.reduce<number>((a, s) => a + (s ?? 0), 0);
  const incompleto = subtotales.some((s) => s === null);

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
