import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FiltroFechas } from "@/components/filtro-fechas";
import { Cargando, Doble, Encabezado, EstadoOperacion, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { PAYMENT_LABEL } from "@/lib/labels";
import { formatRate, sumCents } from "@/lib/money/money";
import { listSales } from "@/lib/queries";
import { rangeFromSearchParams } from "@/lib/rango";

export const metadata: Metadata = { title: "Ventas" };

export default function VentasPage({ searchParams }: PageProps<"/ventas">) {
  return (
    <>
      <Encabezado titulo="Ventas" descripcion="Cada venta guarda su moneda y el tipo de cambio de ese día.">
        <Link href="/ventas/nueva" className="boton boton-acento">
          Nueva venta
        </Link>
      </Encabezado>
      <Suspense fallback={<Cargando />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/ventas">["searchParams"] }) {
  await requireStaff();
  const { desde, hasta, mesActual } = rangeFromSearchParams(await searchParams);
  const ventas = await listSales(desde, hasta);
  const vigentes = ventas.filter((v) => v.status === "REGISTRADA");

  return (
    <>
      <FiltroFechas ruta="/ventas" desde={desde} hasta={hasta} mesActual={mesActual} />
      {ventas.length === 0 ? (
        <Vacio>No hay ventas en estas fechas.</Vacio>
      ) : (
        <TablaCaja etiqueta="Lista de ventas">
          <table className="tabla">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th className="num">Total</th>
                <th className="num">TC</th>
                <th className="num">En Bs / $us</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {ventas.map((v) => (
                <tr key={v.id} className={v.status === "ANULADA" ? "text-tinta-suave line-through decoration-1" : ""}>
                  <td>
                    <Link href={`/ventas/${v.id}`} className="font-semibold text-aceite-oscuro underline">
                      V-{v.number}
                    </Link>
                  </td>
                  <td className="cifra whitespace-nowrap">{formatDateBo(v.date)}</td>
                  <td>
                    {v.customer.name}
                    <span className="block text-xs text-tinta-suave">{PAYMENT_LABEL[v.paymentMethod]}</span>
                  </td>
                  <td className="num">
                    <Monto cents={v.totalCents} currency={v.currency} />
                  </td>
                  <td className="num">{formatRate(v.rateE4)}</td>
                  <td className="num">
                    <Doble bobCents={v.both.bobCents} usdCents={v.both.usdCents} />
                  </td>
                  <td>
                    <EstadoOperacion status={v.status} />
                    {v.status === "REGISTRADA" && v.saldoCents > 0 && (
                      <span className="mt-1 block text-xs font-semibold whitespace-nowrap text-alerta">
                        Debe <Monto cents={v.saldoCents} currency={v.currency} />
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  Total del período ({vigentes.length} {vigentes.length === 1 ? "venta" : "ventas"}, sin anuladas)
                </td>
                <td className="num">
                  <Doble
                    bobCents={sumCents(vigentes.map((v) => v.both.bobCents))}
                    usdCents={sumCents(vigentes.map((v) => v.both.usdCents))}
                  />
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TablaCaja>
      )}
    </>
  );
}
