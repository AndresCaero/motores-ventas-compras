"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/lib/result";

export type ReclamoVista = {
  id: string;
  fecha: string;
  descripcion: string;
  resuelto: boolean;
  resolucion: string | null;
  registradoPor: string;
};

/** Reclamos de una línea con garantía: lista, nuevo reclamo y resolución. */
export function Reclamos({
  saleItemId,
  vigente,
  hoy,
  puedeResolver,
  reclamos,
  registrar,
  resolver,
}: {
  saleItemId: string;
  vigente: boolean;
  hoy: string;
  puedeResolver: boolean;
  reclamos: ReclamoVista[];
  registrar: (saleItemId: string, raw: unknown) => Promise<Result<null>>;
  resolver: (claimId: string, resolucion: string) => Promise<Result<null>>;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState(hoy);
  const [descripcion, setDescripcion] = useState("");
  const [resolviendo, setResolviendo] = useState<string | null>(null);
  const [resolucion, setResolucion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const correr = (fn: () => Promise<Result<null>>, despues: () => void) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      despues();
      router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      {reclamos.map((r) => (
        <div key={r.id} className={`rounded-md border px-3 py-2 text-sm ${r.resuelto ? "border-filete bg-banco" : "border-alerta bg-alerta-claro"}`}>
          <p>
            <span className="font-semibold">{r.fecha}</span> · {r.descripcion}
            <span className="block text-xs text-tinta-suave">Registró {r.registradoPor}</span>
          </p>
          {r.resuelto ? (
            <p className="mt-1 text-ok">Resuelto: {r.resolucion}</p>
          ) : puedeResolver ? (
            resolviendo === r.id ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  className="campo min-h-9 flex-1 text-sm"
                  placeholder="Cómo se resolvió"
                  value={resolucion}
                  onChange={(e) => setResolucion(e.target.value)}
                  aria-label="Cómo se resolvió el reclamo"
                />
                <button
                  type="button"
                  className="boton boton-primario min-h-9 px-3 text-sm"
                  disabled={pending || resolucion.trim().length < 3}
                  onClick={() => correr(() => resolver(r.id, resolucion), () => (setResolviendo(null), setResolucion("")))}
                >
                  Guardar
                </button>
              </div>
            ) : (
              <button type="button" className="boton boton-linea mt-2 min-h-9 px-3 text-sm" onClick={() => setResolviendo(r.id)}>
                Marcar resuelto
              </button>
            )
          ) : (
            <p className="mt-1 font-semibold text-alerta">Abierto</p>
          )}
        </div>
      ))}

      {vigente &&
        (abierto ? (
          <div className="space-y-2 rounded-md bg-banco p-3">
            <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
              <input type="date" className="campo" max={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} aria-label="Fecha del reclamo" />
              <input
                className="campo"
                placeholder="Qué falla o qué reclama el cliente"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                aria-label="Descripción del reclamo"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="boton boton-acento min-h-9 px-3 text-sm"
                disabled={pending || descripcion.trim().length < 5}
                onClick={() => correr(() => registrar(saleItemId, { fecha, descripcion }), () => (setAbierto(false), setDescripcion("")))}
              >
                {pending ? "Guardando…" : "Registrar reclamo"}
              </button>
              <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => setAbierto(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="boton boton-linea min-h-9 px-3 text-sm" onClick={() => setAbierto(true)}>
            + Reclamo
          </button>
        ))}

      {error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-sm text-alerta">
          {error}
        </p>
      )}
    </div>
  );
}
