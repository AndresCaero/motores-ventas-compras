import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FiltroFechas } from "@/components/filtro-fechas";
import { Cargando, Doble, Encabezado, EstadoOperacion, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { formatRate, sumCents } from "@/lib/money/money";
import { listPurchases } from "@/lib/queries";
import { rangeFromSearchParams } from "@/lib/rango";

export const metadata: Metadata = { title: "Compras" };

export default function ComprasPage({ searchParams }: PageProps<"/compras">) {
  return (
    <>
      <Encabezado titulo="Compras" descripcion="Motores y repuestos que entran al inventario, con el tipo de cambio de cada compra.">
        <Link href="/compras/nueva" className="boton boton-acento">
          Nueva compra
        </Link>
      </Encabezado>
      <Suspense fallback={<Cargando />}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/compras">["searchParams"] }) {
  await requireAdmin();
  const { desde, hasta, mesActual } = rangeFromSearchParams(await searchParams);
  const compras = await listPurchases(desde, hasta);
  const vigentes = compras.filter((c) => c.status === "REGISTRADA");

  return (
    <>
      <FiltroFechas ruta="/compras" desde={desde} hasta={hasta} mesActual={mesActual} />
      {compras.length === 0 ? (
        <Vacio>No hay compras en estas fechas.</Vacio>
      ) : (
        <TablaCaja etiqueta="Lista de compras">
          <table className="tabla">
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th className="num">Total</th>
                <th className="num">TC</th>
                <th className="num">En Bs / $us</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {compras.map((c) => (
                <tr key={c.id} className={c.status === "ANULADA" ? "text-tinta-suave line-through decoration-1" : ""}>
                  <td>
                    <Link href={`/compras/${c.id}`} className="font-semibold text-aceite-oscuro underline">
                      C-{c.number}
                    </Link>
                  </td>
                  <td className="cifra whitespace-nowrap">{formatDateBo(c.date)}</td>
                  <td>
                    {c.supplier.name}
                    <span className="block text-xs text-tinta-suave">
                      {c._count.items} {c._count.items === 1 ? "línea" : "líneas"}
                    </span>
                  </td>
                  <td className="num">
                    <Monto cents={c.totalCents} currency={c.currency} />
                  </td>
                  <td className="num">{formatRate(c.rateE4)}</td>
                  <td className="num">
                    <Doble bobCents={c.both.bobCents} usdCents={c.both.usdCents} />
                  </td>
                  <td>
                    <EstadoOperacion status={c.status} />
                    {c.status === "REGISTRADA" && c.saldoCents > 0 && (
                      <span className="mt-1 block text-xs font-semibold whitespace-nowrap text-alerta">
                        Se debe <Monto cents={c.saldoCents} currency={c.currency} />
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  Total del período ({vigentes.length} {vigentes.length === 1 ? "compra" : "compras"}, sin anuladas)
                </td>
                <td className="num">
                  <Doble
                    bobCents={sumCents(vigentes.map((c) => c.both.bobCents))}
                    usdCents={sumCents(vigentes.map((c) => c.both.usdCents))}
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
