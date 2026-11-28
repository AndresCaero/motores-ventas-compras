"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Result } from "@/lib/result";

/** Botón para anular una compra o venta, con motivo obligatorio. */
export function Anular({
  id,
  que,
  accion,
}: {
  id: string;
  que: "compra" | "venta" | "cotización";
  accion: (id: string, motivo: string) => Promise<Result<unknown>>;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!abierto) {
    return (
      <button type="button" className="boton boton-peligro" onClick={() => setAbierto(true)}>
        Anular {que}
      </button>
    );
  }

  return (
    <form
      className="caja w-full space-y-3 p-4 sm:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await accion(id, motivo);
          if (!res.ok) return setError(res.error);
          setAbierto(false);
          router.refresh();
        });
      }}
    >
      <p className="text-sm text-tinta-suave">
        {que === "venta"
          ? "Los motores vuelven a stock y los repuestos vuelven al inventario. Si ya cobró algo, devuélvalo al cliente: los cobros quedan registrados."
          : que === "compra"
            ? "Los repuestos salen del inventario y los motores quedan de baja. Si ya pagó algo, gestione la devolución con el proveedor."
            : "No afecta el stock."}{" "}
        La {que} queda en el historial como anulada{que === "cotización" ? "" : " y no cuenta en los reportes"}.
      </p>
      <label className="block">
        <span className="etiqueta">Motivo de la anulación</span>
        <textarea
          className="campo"
          rows={2}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          required
          maxLength={300}
          aria-invalid={!!error}
        />
      </label>
      {error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-sm text-alerta">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="boton boton-peligro" disabled={pending || !motivo.trim()}>
          {pending ? "Anulando…" : `Confirmar anulación`}
        </button>
        <button type="button" className="boton boton-linea" onClick={() => setAbierto(false)} disabled={pending}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
