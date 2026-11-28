import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Anular } from "@/components/anular";
import { Aviso, Cargando, Doble, EstadoOperacion, Monto, TablaCaja, Volver } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { CONDITION_LABEL, FUEL_LABEL } from "@/lib/labels";
import { formatRate, toBothCurrencies } from "@/lib/money/money";
import { getPurchase } from "@/lib/queries";
import { anularCompra } from "../actions";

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Compra C-{c.number}</h1>
          <p className="mt-1 text-tinta-suave">
            {c.supplier.name} · {formatDateBo(c.date)} · registrada por {c.createdBy.name}
          </p>
        </div>
        <EstadoOperacion status={c.status} />
      </div>

      {c.status === "ANULADA" && (
        <Aviso tono="error">
          Anulada el {c.annulledAt ? formatDateBo(c.annulledAt) : "—"}
          {c.annulledBy ? ` por ${c.annulledBy.name}` : ""}. Motivo: {c.annulReason}
        </Aviso>
      )}

      <dl className="caja grid grid-cols-2 gap-px overflow-hidden bg-filete sm:grid-cols-4">
        {[
          { k: "Moneda", v: c.currency === "USD" ? "Dólares" : "Bolivianos" },
          { k: "Tipo de cambio", v: `${formatRate(c.rateE4)} Bs por 1 $us` },
          { k: "Total", v: <Monto cents={c.totalCents} currency={c.currency} /> },
          { k: "En Bs / $us", v: <Doble bobCents={total.bobCents} usdCents={total.usdCents} className="items-start" /> },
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
              <th className="num">En Bs / $us</th>
            </tr>
          </thead>
          <tbody>
            {c.items.map((i) => {
              const both = toBothCurrencies({ cents: i.subtotalCents, currency: c.currency }, c.rateE4);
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
                  <td className="num">
                    <Doble bobCents={both.bobCents} usdCents={both.usdCents} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TablaCaja>

      {c.notes && <p className="text-tinta-suave">Notas: {c.notes}</p>}

      {c.status === "REGISTRADA" && <Anular id={c.id} que="compra" accion={anularCompra} />}
    </div>
  );
}
