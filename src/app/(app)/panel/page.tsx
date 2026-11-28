import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando, Doble, EstadoOperacion, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo, formatMonth, formatMonthShort, shiftMonth } from "@/lib/fechas";
import { formatMoney } from "@/lib/money/money";
import { dashboardData } from "@/lib/queries";
import { monthFromSearchParams } from "@/lib/rango";

export const metadata: Metadata = { title: "Panel" };

export default function PanelPage({ searchParams }: PageProps<"/panel">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <Cargando alto="h-10" />
          <Cargando alto="h-32" />
          <Cargando alto="h-64" />
        </div>
      }
    >
      <Panel searchParams={searchParams} />
    </Suspense>
  );
}

async function Panel({ searchParams }: { searchParams: PageProps<"/panel">["searchParams"] }) {
  const user = await requireStaff();
  const esAdmin = user.role === "ADMIN";
  const { mes, mesActual } = monthFromSearchParams(await searchParams);
  const d = await dashboardData(mes);
  const t = d.report.totales;
  const max = Math.max(1, ...d.series.flatMap((p) => [p.ventasBobCents, esAdmin ? p.comprasBobCents : 0]));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-tinta-suave">Hola, {user.name.split(" ")[0]}</p>
          <h1 className="text-2xl font-semibold capitalize sm:text-3xl">{formatMonth(mes)}</h1>
        </div>
        <nav aria-label="Cambiar de mes" className="flex gap-2">
          <Link href={`/panel?mes=${shiftMonth(mes, -1)}`} className="boton boton-linea min-h-10 px-3 text-sm">
            ← Anterior
          </Link>
          {mes < mesActual && (
            <Link href={`/panel?mes=${shiftMonth(mes, 1)}`} className="boton boton-linea min-h-10 px-3 text-sm">
              Siguiente →
            </Link>
          )}
          <Link href="/ventas/nueva" className="boton boton-acento min-h-10 px-3 text-sm">
            Nueva venta
          </Link>
        </nav>
      </div>

      <dl className={`caja grid grid-cols-1 gap-px overflow-hidden bg-filete sm:grid-cols-2 ${esAdmin ? "lg:grid-cols-4" : ""}`}>
        <Kpi titulo={`Ventas (${t.cantidadVentas})`} bob={t.ventas.bobCents} usd={t.ventas.usdCents} />
        {esAdmin && <Kpi titulo="Margen" bob={t.margen.bobCents} usd={t.margen.usdCents} tono="text-ok" />}
        {esAdmin && <Kpi titulo={`Compras (${t.cantidadCompras})`} bob={t.compras.bobCents} usd={t.compras.usdCents} />}
        {esAdmin ? (
          <Kpi titulo="Stock a costo" bob={d.valuation.total.bobCents} usd={d.valuation.total.usdCents} />
        ) : (
          <div className="bg-carton px-5 py-4">
            <dt className="text-sm font-semibold text-tinta-suave">En stock</dt>
            <dd className="mt-1 text-2xl font-semibold">
              {d.valuation.motores.cantidad} {d.valuation.motores.cantidad === 1 ? "motor" : "motores"}
            </dd>
            <dd className="text-sm text-tinta-suave">{d.valuation.repuestos.unidades} repuestos</dd>
          </div>
        )}
      </dl>

      <Link href="/cuentas" className={`caja grid gap-px overflow-hidden bg-filete no-underline hover:border-aceite ${esAdmin ? "sm:grid-cols-2" : ""}`}>
        <div className="bg-carton px-5 py-4">
          <p className="text-sm font-semibold text-tinta-suave">
            Por cobrar ({d.porCobrar.cantidad})
            {d.porCobrarVencidas > 0 && <span className="text-alerta"> · {d.porCobrarVencidas} vencida{d.porCobrarVencidas === 1 ? "" : "s"}</span>}
          </p>
          <p className={`cifra mt-1 text-xl font-semibold ${d.porCobrar.bobCents > 0 ? "text-alerta" : ""}`}>{formatMoney(d.porCobrar.bobCents, "BOB")}</p>
          <p className="cifra text-sm text-tinta-suave">{formatMoney(d.porCobrar.usdCents, "USD")}</p>
        </div>
        {esAdmin && (
          <div className="bg-carton px-5 py-4">
            <p className="text-sm font-semibold text-tinta-suave">Por pagar a proveedores ({d.porPagar.cantidad})</p>
            <p className="cifra mt-1 text-xl font-semibold">{formatMoney(d.porPagar.bobCents, "BOB")}</p>
            <p className="cifra text-sm text-tinta-suave">{formatMoney(d.porPagar.usdCents, "USD")}</p>
          </div>
        )}
      </Link>

      <section aria-labelledby="serie" className="caja p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="serie" className="font-semibold">
            Últimos 6 meses (Bs)
          </h2>
          <p className="flex gap-4 text-sm text-tinta-suave">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-sm bg-aceite" aria-hidden /> Ventas
            </span>
            {esAdmin && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-3 rounded-sm bg-tinta-suave" aria-hidden /> Compras
              </span>
            )}
          </p>
        </div>
        <ol className="mt-4 grid h-44 grid-cols-6 items-end gap-2 sm:gap-4">
          {d.series.map((p) => (
            <li key={p.mes} className="flex h-full flex-col justify-end">
              <div className="flex flex-1 items-end justify-center gap-1">
                <span
                  className="w-full max-w-7 rounded-t-sm bg-aceite"
                  style={{ height: `${(p.ventasBobCents / max) * 100}%`, minHeight: p.ventasBobCents ? 2 : 0 }}
                  title={`Ventas: ${formatMoney(p.ventasBobCents, "BOB")}`}
                />
                {esAdmin && (
                  <span
                    className="w-full max-w-7 rounded-t-sm bg-tinta-suave"
                    style={{ height: `${(p.comprasBobCents / max) * 100}%`, minHeight: p.comprasBobCents ? 2 : 0 }}
                    title={`Compras: ${formatMoney(p.comprasBobCents, "BOB")}`}
                  />
                )}
              </div>
              <span className={`mt-1 text-center text-xs ${p.mes === mes ? "font-bold text-tinta" : "text-tinta-suave"}`}>
                {formatMonthShort(p.mes)}
              </span>
              <span className="sr-only">
                {formatMonth(p.mes)}: ventas {formatMoney(p.ventasBobCents, "BOB")}
                {esAdmin ? `, compras ${formatMoney(p.comprasBobCents, "BOB")}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="en-stock" className="space-y-3">
          <h2 id="en-stock" className="text-lg font-semibold">
            Motores en stock ({d.enginesInStock.length})
          </h2>
          {d.enginesInStock.length === 0 ? (
            <Vacio>No hay motores en stock.</Vacio>
          ) : (
            <TablaCaja etiqueta="Motores en stock">
              <table className="tabla">
                <tbody>
                  {d.enginesInStock.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <span className="font-semibold">
                          {e.brand} {e.code}
                        </span>
                        <span className="block text-sm text-tinta-suave">n.º {e.serialNumber}</span>
                      </td>
                      {esAdmin && (
                        <td className="num">{e.costBoth ? <Doble bobCents={e.costBoth.bobCents} usdCents={e.costBoth.usdCents} /> : "—"}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaCaja>
          )}
        </section>

        <section aria-labelledby="bajo-minimo" className="space-y-3">
          <h2 id="bajo-minimo" className="text-lg font-semibold">
            Repuestos para reponer ({d.lowStock.length})
          </h2>
          {d.lowStock.length === 0 ? (
            <Vacio>Ningún repuesto está en el mínimo o por debajo.</Vacio>
          ) : (
            <TablaCaja etiqueta="Repuestos en el mínimo o por debajo">
              <table className="tabla">
                <tbody>
                  {d.lowStock.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <span className="font-semibold">{p.name}</span>
                        <span className="block text-sm text-tinta-suave">{p.sku}</span>
                      </td>
                      <td className="num font-semibold text-alerta">
                        {p.stock} <span className="font-normal text-tinta-suave">/ mín. {p.minStock}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaCaja>
          )}
        </section>

        {esAdmin && (
          <section aria-labelledby="top" className="space-y-3">
            <h2 id="top" className="text-lg font-semibold">
              Lo que más dejó en el mes
            </h2>
            {d.top.length === 0 ? (
              <Vacio>Sin ventas en el mes.</Vacio>
            ) : (
              <TablaCaja etiqueta="Artículos con más margen en el mes">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Artículo</th>
                      <th className="num">Cant.</th>
                      <th className="num">Margen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.top.map((x) => (
                      <tr key={x.articulo}>
                        <td>{x.articulo}</td>
                        <td className="num">{x.cantidad}</td>
                        <td className="num">
                          <Doble bobCents={x.margenBobCents} usdCents={x.margenUsdCents} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TablaCaja>
            )}
          </section>
        )}

        <section aria-labelledby="ultimas" className="space-y-3">
          <h2 id="ultimas" className="text-lg font-semibold">
            Últimas operaciones
          </h2>
          {d.recent.length === 0 ? (
            <Vacio>Todavía no hay operaciones.</Vacio>
          ) : (
            <TablaCaja etiqueta="Últimas operaciones">
              <table className="tabla">
                <tbody>
                  {d.recent
                    .filter((r) => esAdmin || r.kind === "VENTA")
                    .map((r) => (
                      <tr key={`${r.kind}-${r.id}`}>
                        <td>
                          <Link
                            href={`/${r.kind === "VENTA" ? "ventas" : "compras"}/${r.id}`}
                            className="font-semibold text-aceite-oscuro underline"
                          >
                            {r.kind === "VENTA" ? "V" : "C"}-{r.number}
                          </Link>
                          <span className="block text-sm text-tinta-suave">
                            {formatDateBo(r.date)} · {r.who}
                          </span>
                        </td>
                        <td className="num">
                          <Monto cents={r.totalCents} currency={r.currency} />
                          {r.status === "ANULADA" && (
                            <span className="mt-1 block">
                              <EstadoOperacion status={r.status} />
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </TablaCaja>
          )}
        </section>
      </div>

      {esAdmin && (
        <p className="text-sm text-tinta-suave">
          Los totales salen del mismo cálculo que{" "}
          <Link href="/reportes" className="font-semibold text-aceite-oscuro underline">
            Reportes
          </Link>
          : cada monto convertido con el tipo de cambio de su operación.
        </p>
      )}
    </div>
  );
}

function Kpi({ titulo, bob, usd, tono = "" }: { titulo: string; bob: number; usd: number; tono?: string }) {
  return (
    <div className="bg-carton px-5 py-4">
      <dt className="text-sm font-semibold text-tinta-suave">{titulo}</dt>
      <dd className={`cifra mt-1 text-2xl font-semibold ${tono}`}>{formatMoney(bob, "BOB")}</dd>
      <dd className="cifra text-sm text-tinta-suave">{formatMoney(usd, "USD")}</dd>
    </div>
  );
}
