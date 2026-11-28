import { getSession } from "@/lib/dal";
import { getSettings } from "@/lib/operations/postventa-service";
import { getQuote } from "@/lib/queries";
import { quoteToPdf } from "@/lib/quotes/pdf";

/** GET /cotizaciones/:id/pdf — descarga la cotización (cualquier persona con sesión). */
export async function GET(_request: Request, ctx: RouteContext<"/cotizaciones/[id]/pdf">) {
  const session = await getSession();
  if (!session) return new Response("Inicie sesión.", { status: 401 });
  const { id } = await ctx.params;
  const [q, negocio] = await Promise.all([getQuote(id), getSettings()]);
  if (!q) return new Response("Cotización no encontrada.", { status: 404 });

  const pdf = await quoteToPdf({
    negocio,
    number: q.number,
    date: q.date,
    validUntil: q.validUntil,
    customerName: q.customerName,
    customerPhone: q.customerPhone,
    currency: q.currency,
    rateE4: q.rateE4,
    totalCents: q.totalCents,
    notes: q.notes,
    items: q.items,
  });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cotizacion-P-${q.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
