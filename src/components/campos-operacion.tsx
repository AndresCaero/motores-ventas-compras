"use client";

import {
  convertCents,
  formatMoney,
  lineSubtotalCents,
  parseAmountToCents,
  parseRate,
  validateExchangeRate,
  type Currency,
} from "@/lib/money/money";

/** Centavos de un monto escrito, o null si todavía no es válido. */
export function centsOrNull(text: string): number | null {
  try {
    return parseAmountToCents(text);
  } catch {
    return null;
  }
}

export function rateOrNull(text: string): number | null {
  try {
    const r = parseRate(text);
    return validateExchangeRate(r) ? null : r;
  } catch {
    return null;
  }
}

export function subtotalOrNull(qty: string | number, unitText: string): number | null {
  const unit = centsOrNull(unitText);
  const q = Number(qty);
  if (unit === null || !Number.isInteger(q) || q <= 0) return null;
  try {
    return lineSubtotalCents(q, unit);
  } catch {
    return null;
  }
}

export type Cabecera = { fecha: string; moneda: Currency; tc: string };

/** Fecha, moneda y tipo de cambio de una operación. */
export function CamposOperacion({
  valor,
  onChange,
  hoy,
  tcSugerido,
}: {
  valor: Cabecera;
  onChange: (v: Cabecera) => void;
  hoy: string;
  tcSugerido: string;
}) {
  const tcInvalido = valor.tc.trim() !== "" && rateOrNull(valor.tc) === null;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <label>
        <span className="etiqueta">Fecha</span>
        <input
          type="date"
          className="campo"
          value={valor.fecha}
          max={hoy}
          onChange={(e) => onChange({ ...valor, fecha: e.target.value })}
          required
        />
      </label>
      <fieldset>
        <legend className="etiqueta">Moneda</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["USD", "BOB"] as const).map((m) => (
            <label
              key={m}
              className={`boton min-h-11 border ${
                valor.moneda === m ? "border-tinta bg-tinta text-white" : "border-filete bg-carton text-tinta"
              }`}
            >
              <input
                type="radio"
                name="moneda"
                value={m}
                checked={valor.moneda === m}
                onChange={() => onChange({ ...valor, moneda: m })}
                className="sr-only"
              />
              {m === "USD" ? "Dólares" : "Bolivianos"}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <span className="etiqueta">Tipo de cambio (Bs por 1 $us)</span>
        <input
          className="campo cifra"
          inputMode="decimal"
          placeholder="6,96"
          value={valor.tc}
          onChange={(e) => onChange({ ...valor, tc: e.target.value })}
          aria-invalid={tcInvalido}
          aria-describedby="tc-ayuda"
          required
        />
        <span id="tc-ayuda" className="mt-1 block text-xs text-tinta-suave">
          {tcInvalido
            ? "Escriba un número entre 1 y 100, con hasta 4 decimales."
            : tcSugerido
              ? `Último usado: ${tcSugerido}`
              : "El de este día; queda guardado con la operación."}
        </span>
      </label>
    </div>
  );
}

/** Total de la operación en su moneda y convertido con su tipo de cambio. */
export function ResumenTotal({ totalCents, cabecera, incompleto }: { totalCents: number; cabecera: Cabecera; incompleto: boolean }) {
  const rate = rateOrNull(cabecera.tc);
  const otra: Currency = cabecera.moneda === "USD" ? "BOB" : "USD";
  return (
    <div className="caja flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-tinta px-5 py-4" aria-live="polite">
      <span className="text-sm font-semibold text-tinta-suave">Total{incompleto ? " (faltan datos en alguna línea)" : ""}</span>
      <span className="text-right">
        <span className="cifra block text-2xl font-semibold">{formatMoney(totalCents, cabecera.moneda)}</span>
        <span className="cifra block text-sm text-tinta-suave">
          {rate ? `= ${formatMoney(convertCents(totalCents, cabecera.moneda, otra, rate), otra)}` : "Escriba el tipo de cambio para ver la conversión"}
        </span>
      </span>
    </div>
  );
}

export type Condicion = { condicion: "CONTADO" | "CREDITO"; vence: string; anticipo: string };

/** Contado o crédito; a crédito, vencimiento y anticipo (en la moneda de la operación). */
export function CamposCondicion({
  valor,
  onChange,
  moneda,
  hoy,
  totalCents,
}: {
  valor: Condicion;
  onChange: (v: Condicion) => void;
  moneda: Currency;
  hoy: string;
  totalCents: number;
}) {
  const anticipo = valor.anticipo.trim() ? centsOrNull(valor.anticipo) : 0;
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="etiqueta">Condición de pago</legend>
        <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
          {(["CONTADO", "CREDITO"] as const).map((c) => (
            <label
              key={c}
              className={`boton min-h-11 border ${
                valor.condicion === c ? "border-tinta bg-tinta text-white" : "border-filete bg-carton text-tinta"
              }`}
            >
              <input
                type="radio"
                name="condicion"
                value={c}
                checked={valor.condicion === c}
                onChange={() => onChange({ ...valor, condicion: c })}
                className="sr-only"
              />
              {c === "CONTADO" ? "Contado" : "A crédito"}
            </label>
          ))}
        </div>
      </fieldset>
      {valor.condicion === "CREDITO" && (
        <div className="grid gap-4 rounded-md bg-banco p-4 sm:grid-cols-3">
          <label className="block">
            <span className="etiqueta">Vence el (opcional)</span>
            <input type="date" className="campo" min={hoy} value={valor.vence} onChange={(e) => onChange({ ...valor, vence: e.target.value })} />
          </label>
          <label className="block">
            <span className="etiqueta">Anticipo ({moneda === "USD" ? "$us" : "Bs"}, opcional)</span>
            <input
              className="campo cifra"
              inputMode="decimal"
              value={valor.anticipo}
              onChange={(e) => onChange({ ...valor, anticipo: e.target.value })}
              aria-invalid={anticipo === null}
            />
          </label>
          <p className="self-end pb-2 text-sm text-tinta-suave" aria-live="polite">
            {anticipo === null
              ? "Anticipo inválido."
              : `Queda por pagar: ${formatMoney(Math.max(totalCents - anticipo, 0), moneda)}`}
          </p>
        </div>
      )}
    </div>
  );
}
