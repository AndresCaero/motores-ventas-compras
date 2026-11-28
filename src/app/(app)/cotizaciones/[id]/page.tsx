import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Anular } from "@/components/anular";
import { Aviso, Cargando, Monto, TablaCaja, Volver } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo, todayLaPaz } from "@/lib/fechas";
import { convertCents, formatMoney, formatRate } from "@/lib/money/money";
import { quoteValidity, whatsappLink } from "@/lib/operations/postventa";
import { getSettings } from "@/lib/operations/postventa-service";
import { getQuote } from "@/lib/queries";
import { anularCotizacion } from "../actions";

export const metadata: Metadata = { title: "Cotización" };

export default function CotizacionPage({ params }: PageProps<"/cotizaciones/[id]">) {
  return (
    <>
      <Volver href="/cotizaciones">Cotizaciones</Volver>
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Detalle params={params} />
      </Suspense>
    </>
  );
}

async function Detalle({ params }: { params: PageProps<"/cotizaciones/[id]">["params"] }) {
  await requireStaff();
  const { id } = await params;
  const [q, negocio] = await Promise.all([getQuote(id), getSettings()]);
  if (!q) notFound();
  const vencida = q.status === "VIGENTE" && quoteValidity(q.validUntil, todayLaPaz()) === "VENCIDA";
  const otra = q.currency === "USD" ? "BOB" : "USD";
  const equivalente = convertCents(q.totalCents, q.currency, otra, q.rateE4);

  const resumen = [
    `*Cotización P-${q.number}* · ${negocio.name}`,
    `Para: ${q.customerName}`,
    ...q.items.map(
      (i) =>
        `• ${i.quantity > 1 ? `${i.quantity} × ` : ""}${i.description}: ${formatMoney(i.subtotalCents, q.currency)}${i.warrantyDays ? ` (garantía ${i.warrantyDays} días)` : ""}`,
    ),
    `*Total: ${formatMoney(q.totalCents, q.currency)}* (${formatMoney(equivalente, otra)} a ${formatRate(q.rateE4)})`,
    `Válida hasta el ${formatDateBo(q.validUntil)}.`,
    negocio.phone ? `Consultas: ${negocio.phone}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">Cotización P-{q.number}</h1>
        <p className="mt-1 text-tinta-suave">
          Para {q.customerName}
          {q.customerPhone ? ` (${q.customerPhone})` : ""} · {formatDateBo(q.date)} · vale hasta el {formatDateBo(q.validUntil)} · hecha por{" "}
          {q.createdBy.name}
        </p>
      </div>

      {q.status === "CONVERTIDA" && q.sale && (
        <Aviso tono="ok">
          Se vendió:{" "}
          <Link href={`/ventas/${q.sale.id}`} className="font-semibold underline">
            venta V-{q.sale.number}
          </Link>
          .
        </Aviso>
      )}
      {q.status === "ANULADA" && <Aviso tono="error">Cotización anulada.</Aviso>}
      {vencida && <Aviso tono="error">Esta cotización ya venció; puede venderse igual o hacer una nueva con precios al día.</Aviso>}

      <TablaCaja etiqueta="Líneas de la cotización">
        <table className="tabla">
          <thead>
            <tr>
              <th>Descripción</th>
              <th className="num">Cant.</th>
              <th className="num">Precio unit.</th>
              <th className="num">Subtotal</th>
              <th className="num">Garantía</th>
            </tr>
          </thead>
          <tbody>
            {q.items.map((i) => (
              <tr key={i.id}>
                <td>{i.description}</td>
                <td className="num">{i.quantity}</td>
                <td className="num">
                  <Monto cents={i.unitPriceCents} currency={q.currency} />
                </td>
                <td className="num">
                  <Monto cents={i.subtotalCents} currency={q.currency} />
                </td>
                <td className="num">{i.warrantyDays ? `${i.warrantyDays} días` : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>
                Total · equivale a {formatMoney(equivalente, otra)} con TC {formatRate(q.rateE4)}
              </td>
              <td className="num">
                <Monto cents={q.totalCents} currency={q.currency} />
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </TablaCaja>

      {q.notes && <p className="text-tinta-suave">Notas: {q.notes}</p>}

      <div className="flex flex-wrap gap-2">
        {/* Descarga directa del archivo (no es una navegación de la app). */}
        <a href={`/cotizaciones/${q.id}/pdf`} className="boton boton-primario" download>
          Descargar PDF
        </a>
        <a href={whatsappLink(q.customerPhone, resumen)} target="_blank" rel="noopener noreferrer" className="boton boton-linea">
          Compartir por WhatsApp
        </a>
        {q.status === "VIGENTE" && (
          <Link href={`/ventas/nueva?cotizacion=${q.id}`} className="boton boton-acento">
            Convertir en venta
          </Link>
        )}
      </div>
      <p className="text-sm text-tinta-suave">WhatsApp envía el resumen en texto; para mandar el PDF, descárguelo y adjúntelo en el chat.</p>

      {q.status === "VIGENTE" && <Anular id={q.id} que="cotización" accion={anularCotizacion} />}
    </div>
  );
}
