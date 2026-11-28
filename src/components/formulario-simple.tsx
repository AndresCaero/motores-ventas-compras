"use client";

import { useActionState, useEffect, useRef } from "react";
import type { Result } from "@/lib/result";

export type CampoSimple = {
  name: string;
  label: string;
  required?: boolean;
  type?: "text" | "email" | "password" | "tel";
  inputMode?: "numeric" | "decimal" | "tel" | "email";
  options?: Record<string, string>;
  autoComplete?: string;
  ancho?: "completo";
};

/** Formulario corto que llama a una acción de servidor y se limpia al guardar. */
export function FormularioSimple({
  titulo,
  campos,
  accion,
  boton,
  exito,
}: {
  titulo: string;
  campos: CampoSimple[];
  accion: (prev: Result<unknown> | null, data: FormData) => Promise<Result<unknown>>;
  boton: string;
  exito: string;
}) {
  const [state, formAction, pending] = useActionState(accion, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={formAction} className="caja space-y-4 p-5">
      <h2 className="font-semibold">{titulo}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((c) => (
          <label key={c.name} className={`block ${c.ancho === "completo" ? "sm:col-span-2" : ""}`}>
            <span className="etiqueta">
              {c.label}
              {c.required ? "" : " (opcional)"}
            </span>
            {c.options ? (
              <select name={c.name} className="campo" required={c.required} defaultValue={Object.keys(c.options)[0]}>
                {Object.entries(c.options).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={c.name}
                type={c.type ?? "text"}
                inputMode={c.inputMode}
                autoComplete={c.autoComplete}
                className="campo"
                required={c.required}
              />
            )}
          </label>
        ))}
      </div>
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`rounded-md px-3 py-2 text-sm ${state.ok ? "bg-ok-claro text-ok" : "bg-alerta-claro text-alerta"}`}
        >
          {state.ok ? exito : state.error}
        </p>
      )}
      <button type="submit" className="boton boton-primario" disabled={pending}>
        {pending ? "Guardando…" : boton}
      </button>
    </form>
  );
}
