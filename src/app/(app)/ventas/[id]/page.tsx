import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Anular } from "@/components/anular";
import { Pagos } from "@/components/pagos";
import { Aviso, Cargando, Doble, EstadoOperacion, Monto, TablaCaja, Volver } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo, todayLaPaz } from "@/lib/fechas";
import { PAYMENT_LABEL } from "@/lib/labels";
import { formatRate, parseRate, sumCents, toBothCurrencies } from "@/lib/money/money";
import { isOverdue, lineMarginBoth } from "@/lib/operations/rules";
import { warrantyStatus } from "@/lib/operations/postventa";
import { getSale } from "@/lib/queries";
import { anularCobro, anularVenta, registrarCobro } from "../actions";

export const metadata: Metadata = { title: "Venta" };

export default function VentaPage({ params }: PageProps<"/ventas/[id]">) {
  return (
    <>
      <Volver href="/ventas">Ventas</Volver>
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Detalle params={params} />
      </Suspense>
    </>
  );
}

async function Detalle({ params }: { params: PageProps<"/ventas/[id]">["params"] }) {
  const user = await requireStaff();
  const esAdmin = user.role === "ADMIN";
  const { id } = await params;
  const v = await getSale(id);
  if (!v) notFound();

  const total = toBothCurrencies({ cents: v.totalCents, currency: v.currency }, v.rateE4);
  const lineas = v.items.map((i) => ({
    ...i,
    both: toBothCurrencies({ cents: i.subtotalCents, currency: v.currency }, v.rateE4),
    margen: lineMarginBoth({ subtotalCents: i.subtotalCents, currency: v.currency, rateE4: v.rateE4 }, i),
  }));
  const costo = { bobCents: sumCents(v.items.map((i) => i.costBobCents)), usdCents: sumCents(v.items.map((i) => i.costUsdCents)) };
  const margen = { bobCents: total.bobCents - costo.bobCents, usdCents: total.usdCents - costo.usdCents };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Venta V-{v.number}</h1>
          <p className="mt-1 text-tinta-suave">
            {v.customer.name}
            {v.customer.ciNit ? ` (${v.customer.ciNit})` : ""} · {formatDateBo(v.date)} ·{" "}
            {v.terms === "CREDITO" ? `a crédito${v.dueDate ? `, vence el ${formatDateBo(v.dueDate)}` : ""}` : PAYMENT_LABEL[v.paymentMethod]} ·
            registrada por {v.createdBy.name}
          </p>
        </div>
        <span className="flex flex-col items-end gap-1">
          <EstadoOperacion status={v.status} />
          {v.status === "REGISTRADA" && isOverdue(v.dueDate, v.saldoCents, todayLaPaz()) && (
            <span className="rounded-full bg-alerta-claro px-2.5 py-0.5 text-xs font-semibold text-alerta">Vencida</span>
          )}
        </span>
      </div>

      {v.status === "ANULADA" && (
        <Aviso tono="error">
          Anulada el {v.annulledAt ? formatDateBo(v.annulledAt) : "—"}
          {v.annulledBy ? ` por ${v.annulledBy.name}` : ""}. Motivo: {v.annulReason}
        </Aviso>
      )}

      <dl className={`caja grid grid-cols-2 gap-px overflow-hidden bg-filete ${esAdmin ? "sm:grid-cols-5" : "sm:grid-cols-4"}`}>
        {[
          { k: "Moneda", v: v.currency === "USD" ? "Dólares" : "Bolivianos" },
          { k: "Tipo de cambio", v: `${formatRate(v.rateE4)} Bs por 1 $us` },
          { k: "Total", v: <Monto cents={v.totalCents} currency={v.currency} /> },
          { k: "En Bs / $us", v: <Doble bobCents={total.bobCents} usdCents={total.usdCents} className="items-start" /> },
          ...(esAdmin ? [{ k: "Margen", v: <Doble bobCents={margen.bobCents} usdCents={margen.usdCents} className="items-start text-ok" /> }] : []),
        ].map((d) => (
          <div key={d.k} className="bg-carton px-4 py-3">
            <dt className="text-xs font-semibold text-tinta-suave">{d.k}</dt>
            <dd className="mt-0.5 font-semibold">{d.v}</dd>
          </div>
        ))}
      </dl>

      <TablaCaja etiqueta="Líneas de la venta">
        <table className="tabla">
          <thead>
            <tr>
              <th>Artículo</th>
              <th className="num">Cant.</th>
              <th className="num">Precio unit.</th>
              <th className="num">Subtotal</th>
              <th className="num">En Bs / $us</th>
              {esAdmin && <th className="num">Costo</th>}
              {esAdmin && <th className="num">Margen</th>}
            </tr>
          </thead>
          <tbody>
            {lineas.map((i) => (
              <tr key={i.id}>
                <td>
                  {i.engine ? (
                    <>
                      <span className="font-semibold">
                        Motor {i.engine.brand} {i.engine.code}
                      </span>
                      <span className="block text-sm text-tinta-suave">
                        N.º {i.engine.serialNumber} · {i.engine.model}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold">{i.sparePart?.name}</span>
                      <span className="block text-sm text-tinta-suave">{i.sparePart?.sku}</span>
                    </>
                  )}
                  {(() => {
                    const g = warrantyStatus(v.date, i.warrantyDays, todayLaPaz());
                    if (!g) return null;
                    const vence = g.vence.split("-").reverse().join("/");
                    return (
                      <Link href="/garantias" className={`mt-1 block text-xs font-semibold no-underline ${g.vigente && v.status === "REGISTRADA" ? "text-ok" : "text-tinta-suave"}`}>
                        Garantía {i.warrantyDays} días · {g.vigente && v.status === "REGISTRADA" ? `vigente hasta el ${vence}` : `hasta el ${vence} (sin vigencia)`}
                      </Link>
                    );
                  })()}
                </td>
                <td className="num">{i.quantity}</td>
                <td className="num">
                  <Monto cents={i.unitPriceCents} currency={v.currency} />
                </td>
                <td className="num">
                  <Monto cents={i.subtotalCents} currency={v.currency} />
                </td>
                <td className="num">
                  <Doble bobCents={i.both.bobCents} usdCents={i.both.usdCents} />
                </td>
                {esAdmin && (
                  <td className="num">
                    <Doble bobCents={i.costBobCents} usdCents={i.costUsdCents} />
                  </td>
                )}
                {esAdmin && (
                  <td className="num">
                    <Doble bobCents={i.margen.bobCents} usdCents={i.margen.usdCents} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCaja>

      {esAdmin && (
        <p className="text-sm text-pretty text-tinta-suave">
          El costo de cada línea quedó guardado al vender: el de la compra del motor (con su tipo de cambio) o el costo
          promedio del repuesto. Si el tipo de cambio cambió entre la compra y la venta, el margen en Bs y en $us no es
          proporcional: esa diferencia es la diferencia cambiaria.
        </p>
      )}

      {v.notes && <p className="text-tinta-suave">Notas: {v.notes}</p>}

      {v.status === "REGISTRADA" && (
        <Pagos
          opId={v.id}
          que="venta"
          opMoneda={v.currency}
          opTcE4={v.rateE4}
          totalCents={v.totalCents}
          saldoCents={v.saldoCents}
          hoy={todayLaPaz()}
          puedeRegistrar
          puedeAnular={esAdmin}
          registrar={registrarCobro}
          anular={anularCobro}
          pagos={v.payments.map((p) => ({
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

      {esAdmin && v.status === "REGISTRADA" && <Anular id={v.id} que="venta" accion={anularVenta} />}
    </div>
  );
}
