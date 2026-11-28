import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando, Encabezado, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo, todayLaPaz } from "@/lib/fechas";
import { quoteValidity } from "@/lib/operations/postventa";
import { listQuotes } from "@/lib/queries";

export const metadata: Metadata = { title: "Cotizaciones" };

export default function CotizacionesPage() {
  return (
    <>
      <Encabezado titulo="Cotizaciones" descripcion="Proformas para enviar por WhatsApp. No mueven stock; al venderse se convierten en venta.">
        <Link href="/cotizaciones/nueva" className="boton boton-acento">
          Nueva cotización
        </Link>
      </Encabezado>
      <Suspense fallback={<Cargando />}>
        <Lista />
      </Suspense>
    </>
  );
}

const CHIP = "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

async function Lista() {
  await requireStaff();
  const hoy = todayLaPaz();
  const cotizaciones = await listQuotes();
  if (cotizaciones.length === 0) return <Vacio>Todavía no hay cotizaciones.</Vacio>;
  return (
    <TablaCaja etiqueta="Cotizaciones">
      <table className="tabla">
        <thead>
          <tr>
            <th>N.º</th>
            <th>Fecha</th>
            <th>Para</th>
            <th className="num">Total</th>
            <th>Vale hasta</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          {cotizaciones.map((q) => {
            const vencida = q.status === "VIGENTE" && quoteValidity(q.validUntil, hoy) === "VENCIDA";
            return (
              <tr key={q.id} className={q.status === "ANULADA" ? "text-tinta-suave line-through decoration-1" : ""}>
                <td>
                  <Link href={`/cotizaciones/${q.id}`} className="font-semibold text-aceite-oscuro underline">
                    P-{q.number}
                  </Link>
                </td>
                <td className="cifra">{formatDateBo(q.date)}</td>
                <td>
                  {q.customerName}
                  {q.customerPhone && <span className="block text-xs text-tinta-suave">{q.customerPhone}</span>}
                </td>
                <td className="num">
                  <Monto cents={q.totalCents} currency={q.currency} />
                </td>
                <td className="cifra">{formatDateBo(q.validUntil)}</td>
                <td>
                  {q.status === "CONVERTIDA" && q.sale ? (
                    <Link href={`/ventas/${q.sale.id}`} className={`${CHIP} bg-ok-claro text-ok`}>
                      Vendida · V-{q.sale.number}
                    </Link>
                  ) : q.status === "ANULADA" ? (
                    <span className={`${CHIP} bg-banco text-tinta-suave`}>Anulada</span>
                  ) : vencida ? (
                    <span className={`${CHIP} bg-alerta-claro text-alerta`}>Vencida</span>
                  ) : (
                    <span className={`${CHIP} bg-aceite-claro text-aceite-oscuro`}>Vigente</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TablaCaja>
  );
}
