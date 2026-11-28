import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Anular } from "@/components/anular";
import { Pagos } from "@/components/pagos";
import { Aviso, Cargando, Doble, EstadoOperacion, Monto, TablaCaja, Volver } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { formatDateBo, todayLaPaz } from "@/lib/fechas";
import { CONDITION_LABEL, EXTRA_LABEL, FUEL_LABEL } from "@/lib/labels";
import { formatRate, parseRate, sumCents, toBothCurrencies } from "@/lib/money/money";
import { engineCostBoth, isOverdue } from "@/lib/operations/rules";
import { getPurchase } from "@/lib/queries";
import { anularCompra, anularPagoCompra, registrarPagoCompra } from "../actions";

export const metadata: Metadata = { title: "Compra" };

export default function CompraPage({ params }: PageProps<"/compras/[id]">) {
  return (
    <>
      <Volver href="/compras">Compras</Volver>
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Detalle params={params} />
      </Suspense>
    </>
  );
}

async function Detalle({ params }: { params: PageProps<"/compras/[id]">["params"] }) {
  await requireAdmin();
  const { id } = await params;
  const c = await getPurchase(id);
  if (!c) notFound();
  const total = toBothCurrencies({ cents: c.totalCents, currency: c.currency }, c.rateE4);
  const extras = { bobCents: sumCents(c.extras.map((x) => x.both.bobCents)), usdCents: sumCents(c.extras.map((x) => x.both.usdCents)) };
  const hayExtras = c.extras.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Compra C-{c.number}</h1>
          <p className="mt-1 text-tinta-suave">
            {c.supplier.name} · {formatDateBo(c.date)} ·{" "}
            {c.terms === "CREDITO" ? `a crédito${c.dueDate ? `, vence el ${formatDateBo(c.dueDate)}` : ""}` : "de contado"} · registrada por{" "}
            {c.createdBy.name}
          </p>
        </div>
        <span className="flex flex-col items-end gap-1">
          <EstadoOperacion status={c.status} />
          {c.status === "REGISTRADA" && isOverdue(c.dueDate, c.saldoCents, todayLaPaz()) && (
            <span className="rounded-full bg-alerta-claro px-2.5 py-0.5 text-xs font-semibold text-alerta">Vencida</span>
          )}
        </span>
      </div>

      {c.status === "ANULADA" && (
        <Aviso tono="error">
          Anulada el {c.annulledAt ? formatDateBo(c.annulledAt) : "—"}
          {c.annulledBy ? ` por ${c.annulledBy.name}` : ""}. Motivo: {c.annulReason}
        </Aviso>
      )}

      <dl className={`caja grid grid-cols-2 gap-px overflow-hidden bg-filete ${hayExtras ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        {[
          { k: "Moneda", v: c.currency === "USD" ? "Dólares" : "Bolivianos" },
          { k: "Tipo de cambio", v: `${formatRate(c.rateE4)} Bs por 1 $us` },
          { k: "Mercadería", v: <Monto cents={c.totalCents} currency={c.currency} /> },
          { k: "En Bs / $us", v: <Doble bobCents={total.bobCents} usdCents={total.usdCents} className="items-start" /> },
          ...(hayExtras
            ? [
                {
                  k: "Costo total con extras",
                  v: <Doble bobCents={total.bobCents + extras.bobCents} usdCents={total.usdCents + extras.usdCents} className="items-start" />,
                },
              ]
            : []),
        ].map((d) => (
          <div key={d.k} className="bg-carton px-4 py-3">
            <dt className="text-xs font-semibold text-tinta-suave">{d.k}</dt>
            <dd className="mt-0.5 font-semibold">{d.v}</dd>
          </div>
        ))}
      </dl>

      <TablaCaja etiqueta="Líneas de la compra">
        <table className="tabla">
          <thead>
            <tr>
              <th>Artículo</th>
              <th className="num">Cant.</th>
              <th className="num">Costo unit.</th>
              <th className="num">Subtotal</th>
              {hayExtras && <th className="num">Parte de extras</th>}
              <th className="num">{hayExtras ? "Costo final Bs / $us" : "En Bs / $us"}</th>
            </tr>
          </thead>
          <tbody>
            {c.items.map((i) => {
              const final = engineCostBoth({ ...i, currency: c.currency, rateE4: c.rateE4 });
              return (
                <tr key={i.id}>
                  <td>
                    {i.engine ? (
                      <>
                        <span className="font-semibold">
                          Motor {i.engine.brand} {i.engine.code}
                        </span>
                        <span className="block text-sm text-tinta-suave">
                          N.º {i.engine.serialNumber} · {i.engine.model} · {FUEL_LABEL[i.engine.fuel]} ·{" "}
                          {CONDITION_LABEL[i.engine.condition]}
                          {i.engine.year ? ` · ${i.engine.year}` : ""}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold">{i.sparePart?.name}</span>
                        <span className="block text-sm text-tinta-suave">{i.sparePart?.sku}</span>
                      </>
                    )}
                  </td>
                  <td className="num">{i.quantity}</td>
                  <td className="num">
                    <Monto cents={i.unitCostCents} currency={c.currency} />
                  </td>
                  <td className="num">
                    <Monto cents={i.subtotalCents} currency={c.currency} />
                  </td>
                  {hayExtras && (
                    <td className="num">
                      <Doble bobCents={i.extraBobCents} usdCents={i.extraUsdCents} />
                    </td>
                  )}
                  <td className="num">
                    <Doble bobCents={final.bobCents} usdCents={final.usdCents} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TablaCaja>

      {hayExtras && (
        <section aria-labelledby="extras" className="space-y-3">
          <h2 id="extras" className="text-xl font-semibold">
            Costos adicionales
          </h2>
          <TablaCaja etiqueta="Costos adicionales">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Concepto</th>
                  <th className="num">Monto</th>
                  <th className="num">TC</th>
                  <th className="num">En Bs / $us</th>
                </tr>
              </thead>
              <tbody>
                {c.extras.map((x) => (
                  <tr key={x.id}>
                    <td>
                      {EXTRA_LABEL[x.type]}
                      {x.description && <span className="block text-sm text-tinta-suave">{x.description}</span>}
                    </td>
                    <td className="num">
                      <Monto cents={x.amountCents} currency={x.currency} />
                    </td>
                    <td className="num">{formatRate(x.rateE4)}</td>
                    <td className="num">
                      <Doble bobCents={x.both.bobCents} usdCents={x.both.usdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total, prorrateado según el subtotal de cada línea</td>
                  <td className="num">
                    <Doble bobCents={extras.bobCents} usdCents={extras.usdCents} />
                  </td>
                </tr>
              </tfoot>
            </table>
          </TablaCaja>
        </section>
      )}

      {c.notes && <p className="text-tinta-suave">Notas: {c.notes}</p>}

      {c.status === "REGISTRADA" && (
        <Pagos
          opId={c.id}
          que="compra"
          opMoneda={c.currency}
          opTcE4={c.rateE4}
          totalCents={c.totalCents}
          saldoCents={c.saldoCents}
          hoy={todayLaPaz()}
          puedeRegistrar
          puedeAnular
          registrar={registrarPagoCompra}
          anular={anularPagoCompra}
          pagos={c.payments.map((p) => ({
            id: p.id,
            fecha: formatDateBo(p.date),
            moneda: p.currency,
            tcE4: parseRate(p.exchangeRate),
            montoCents: p.amountCents,
            aplicadoCents: p.appliedCents,
            metodo: p.method,
            notas: p.notes,
            anulado: p.status === "ANULADA",
            motivo: p.annulReason,
            registradoPor: p.createdBy.name,
          }))}
        />
      )}

      {c.status === "REGISTRADA" && <Anular id={c.id} que="compra" accion={anularCompra} />}
    </div>
  );
}
