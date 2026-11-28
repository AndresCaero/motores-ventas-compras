import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FiltroFechas } from "@/components/filtro-fechas";
import { Cargando, Doble, Encabezado, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { formatRate } from "@/lib/money/money";
import { reportData } from "@/lib/queries";
import { rangeFromSearchParams } from "@/lib/rango";

export const metadata: Metadata = { title: "Reportes" };

export default function ReportesPage({ searchParams }: PageProps<"/reportes">) {
  return (
    <>
      <Encabezado
        titulo="Reportes"
        descripcion="Ventas, compras y margen del período, en bolivianos y en dólares, con el tipo de cambio de cada operación."
      />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/reportes">["searchParams"] }) {
  await requireAdmin();
  const { desde, hasta, mesActual } = rangeFromSearchParams(await searchParams);
  const r = await reportData(desde, hasta);
  const t = r.totales;
  const descarga = (formato: "xlsx" | "pdf") => `/reportes/descargar?formato=${formato}&desde=${desde}&hasta=${hasta}`;

  return (
    <div className="space-y-8">
      <FiltroFechas ruta="/reportes" desde={desde} hasta={hasta} mesActual={mesActual} />

      <div className="flex flex-wrap gap-2">
        {/* Enlaces de descarga normales: el navegador baja el archivo (no es una navegación de la app). */}
        <a href={descarga("xlsx")} className="boton boton-acento" download>
          Descargar Excel
        </a>
        <a href={descarga("pdf")} className="boton boton-primario" download>
          Descargar PDF
        </a>
      </div>

      <dl className="caja grid grid-cols-2 gap-px overflow-hidden bg-filete lg:grid-cols-4">
        {[
          { k: `Ventas (${t.cantidadVentas})`, v: t.ventas },
          { k: "Costo de lo vendido", v: t.costoVendido },
          { k: "Margen", v: t.margen, tono: "text-ok" },
          { k: `Compras con extras (${t.cantidadCompras})`, v: t.compras },
        ].map((d) => (
          <div key={d.k} className="bg-carton px-5 py-4">
            <dt className="text-sm font-semibold text-tinta-suave">{d.k}</dt>
            <dd className={`mt-1 text-xl font-semibold ${d.tono ?? ""}`}>
              <Doble bobCents={d.v.bobCents} usdCents={d.v.usdCents} className="items-start" />
            </dd>
          </div>
        ))}
      </dl>

      <section aria-labelledby="r-ventas" className="space-y-3">
        <h2 id="r-ventas" className="text-xl font-semibold">
          Ventas
        </h2>
        {r.ventas.length === 0 ? (
          <Vacio>Sin ventas en el período.</Vacio>
        ) : (
          <TablaCaja etiqueta="Ventas del período">
            <table className="tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>Cliente</th>
                  <th className="num">Total</th>
                  <th className="num">TC</th>
                  <th className="num">Total Bs / $us</th>
                  <th className="num">Margen Bs / $us</th>
                </tr>
              </thead>
              <tbody>
                {r.ventas.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <Link href={`/ventas/${v.id}`} className="font-semibold text-aceite-oscuro underline">
                        V-{v.numero}
                      </Link>
                    </td>
                    <td className="cifra">{formatDateBo(v.fecha)}</td>
                    <td>{v.cliente}</td>
                    <td className="num">
                      <Monto cents={v.totalCents} currency={v.moneda} />
                    </td>
                    <td className="num">{formatRate(v.tcE4)}</td>
                    <td className="num">
                      <Doble bobCents={v.totalBobCents} usdCents={v.totalUsdCents} />
                    </td>
                    <td className="num">
                      <Doble bobCents={v.margenBobCents} usdCents={v.margenUsdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total</td>
                  <td className="num">
                    <Doble bobCents={t.ventas.bobCents} usdCents={t.ventas.usdCents} />
                  </td>
                  <td className="num">
                    <Doble bobCents={t.margen.bobCents} usdCents={t.margen.usdCents} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </TablaCaja>
        )}
      </section>

      <section aria-labelledby="r-compras" className="space-y-3">
        <h2 id="r-compras" className="text-xl font-semibold">
          Compras
        </h2>
        {r.compras.length === 0 ? (
          <Vacio>Sin compras en el período.</Vacio>
        ) : (
          <TablaCaja etiqueta="Compras del período">
            <table className="tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>Proveedor</th>
                  <th className="num">Total</th>
                  <th className="num">TC</th>
                  <th className="num">Mercadería Bs / $us</th>
                  <th className="num">Costos extra</th>
                  <th className="num">Costo total</th>
                </tr>
              </thead>
              <tbody>
                {r.compras.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link href={`/compras/${c.id}`} className="font-semibold text-aceite-oscuro underline">
                        C-{c.numero}
                      </Link>
                    </td>
                    <td className="cifra">{formatDateBo(c.fecha)}</td>
                    <td>{c.proveedor}</td>
                    <td className="num">
                      <Monto cents={c.totalCents} currency={c.moneda} />
                    </td>
                    <td className="num">{formatRate(c.tcE4)}</td>
                    <td className="num">
                      <Doble bobCents={c.totalBobCents} usdCents={c.totalUsdCents} />
                    </td>
                    <td className="num">
                      {c.extrasBobCents > 0 ? <Doble bobCents={c.extrasBobCents} usdCents={c.extrasUsdCents} /> : "—"}
                    </td>
                    <td className="num font-semibold">
                      <Doble bobCents={c.costoTotalBobCents} usdCents={c.costoTotalUsdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total</td>
                  <td className="num">
                    <Doble bobCents={t.compras.bobCents - t.costosExtra.bobCents} usdCents={t.compras.usdCents - t.costosExtra.usdCents} />
                  </td>
                  <td className="num">
                    <Doble bobCents={t.costosExtra.bobCents} usdCents={t.costosExtra.usdCents} />
                  </td>
                  <td className="num">
                    <Doble bobCents={t.compras.bobCents} usdCents={t.compras.usdCents} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </TablaCaja>
        )}
      </section>

      <section aria-labelledby="r-margen" className="space-y-3">
        <h2 id="r-margen" className="text-xl font-semibold">
          Margen por artículo
        </h2>
        {r.margen.length === 0 ? (
          <Vacio>Sin artículos vendidos en el período.</Vacio>
        ) : (
          <TablaCaja etiqueta="Margen por artículo">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Venta</th>
                  <th>Artículo</th>
                  <th className="num">Cant.</th>
                  <th className="num">Venta</th>
                  <th className="num">Costo</th>
                  <th className="num">Margen</th>
                </tr>
              </thead>
              <tbody>
                {r.margen.map((m, i) => (
                  <tr key={i}>
                    <td className="cifra">V-{m.venta}</td>
                    <td>{m.articulo}</td>
                    <td className="num">{m.cantidad}</td>
                    <td className="num">
                      <Doble bobCents={m.ventaBobCents} usdCents={m.ventaUsdCents} />
                    </td>
                    <td className="num">
                      <Doble bobCents={m.costoBobCents} usdCents={m.costoUsdCents} />
                    </td>
                    <td className="num">
                      <Doble bobCents={m.margenBobCents} usdCents={m.margenUsdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>
        )}
        <p className="text-sm text-pretty text-tinta-suave">
          Si el tipo de cambio cambió entre la compra y la venta, el margen en Bs y en $us no es proporcional: esa diferencia es
          la diferencia cambiaria. Las operaciones anuladas no se incluyen.
        </p>
      </section>
    </div>
  );
}
