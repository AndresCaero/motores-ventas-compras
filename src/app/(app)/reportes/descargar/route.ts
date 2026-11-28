import { getSession } from "@/lib/dal";
import { dayRange, parseDateInput } from "@/lib/fechas";
import { balancesData, reportData } from "@/lib/queries";
import { reportToExcel } from "@/lib/reports/excel";
import { reportToPdf } from "@/lib/reports/pdf";

const TYPES = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;

/** GET /reportes/descargar?formato=xlsx|pdf&desde=aaaa-mm-dd&hasta=aaaa-mm-dd (solo administrador). */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response("Inicie sesión para descargar reportes.", { status: 401 });
  if ((session.user as { role?: string }).role !== "ADMIN") {
    return new Response("Solo el administrador puede descargar reportes.", { status: 403 });
  }

  const url = new URL(request.url);
  const formato = url.searchParams.get("formato");
  if (formato !== "xlsx" && formato !== "pdf") return new Response("Formato inválido.", { status: 400 });

  let desde: string;
  let hasta: string;
  try {
    desde = parseDateInput(url.searchParams.get("desde") ?? "");
    hasta = parseDateInput(url.searchParams.get("hasta") ?? "");
    const { gte, lt } = dayRange(desde, hasta);
    if (lt.getTime() - gte.getTime() > 366 * 24 * 60 * 60 * 1000) {
      return new Response("El período no puede ser mayor a un año.", { status: 400 });
    }
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Fechas inválidas.", { status: 400 });
  }

  const [report, saldos] = await Promise.all([reportData(desde, hasta), balancesData()]);
  const body = formato === "xlsx" ? await reportToExcel(report, desde, hasta, saldos) : await reportToPdf(report, desde, hasta, saldos);

  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": TYPES[formato],
      "Content-Disposition": `attachment; filename="reporte-motores-${desde}-al-${hasta}.${formato}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
