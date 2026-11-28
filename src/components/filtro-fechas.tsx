import Link from "next/link";
import { monthBounds, shiftMonth } from "@/lib/fechas";

/**
 * Filtro por rango de fechas con un formulario GET (funciona sin JavaScript).
 * `mes` es el mes del rango actual, para los atajos de mes anterior y siguiente.
 */
export function FiltroFechas({
  ruta,
  desde,
  hasta,
  mesActual,
}: {
  ruta: string;
  desde: string;
  hasta: string;
  mesActual: string;
}) {
  const mes = desde.slice(0, 7);
  const anterior = monthBounds(shiftMonth(mes, -1));
  const siguiente = monthBounds(shiftMonth(mes, 1));
  const hoy = monthBounds(mesActual);
  const link = (r: { desde: string; hasta: string }) => `${ruta}?desde=${r.desde}&hasta=${r.hasta}`;

  return (
    <div className="caja mb-6 p-4">
      <form method="get" action={ruta} className="flex flex-wrap items-end gap-3">
        <label className="min-w-36 flex-1">
          <span className="etiqueta">Desde</span>
          <input type="date" name="desde" defaultValue={desde} className="campo" required />
        </label>
        <label className="min-w-36 flex-1">
          <span className="etiqueta">Hasta</span>
          <input type="date" name="hasta" defaultValue={hasta} className="campo" required />
        </label>
        <button type="submit" className="boton boton-primario">
          Ver
        </button>
      </form>
      <nav aria-label="Atajos de mes" className="mt-3 flex flex-wrap gap-2 text-sm">
        <Link href={link(anterior)} className="boton boton-linea min-h-9 px-3 py-1">
          ← Mes anterior
        </Link>
        <Link href={link(hoy)} className="boton boton-linea min-h-9 px-3 py-1">
          Este mes
        </Link>
        {mes < mesActual && (
          <Link href={link(siguiente)} className="boton boton-linea min-h-9 px-3 py-1">
            Mes siguiente →
          </Link>
        )}
      </nav>
    </div>
  );
}
