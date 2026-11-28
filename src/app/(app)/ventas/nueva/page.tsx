import type { Metadata } from "next";
import { Suspense } from "react";
import { Aviso, Cargando, Encabezado, Volver } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { todayLaPaz } from "@/lib/fechas";
import { formatRate } from "@/lib/money/money";
import { getSettings } from "@/lib/operations/postventa-service";
import { quoteForSale, saleFormOptions } from "@/lib/queries";
import { FormularioVenta, type InicialVenta } from "./formulario-venta";

export const metadata: Metadata = { title: "Nueva venta" };

/** Centavos → texto "1234,56" para precargar un campo (sin float). */
const texto = (cents: number) => `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, "0")}`;

export default function NuevaVentaPage({ searchParams }: PageProps<"/ventas/nueva">) {
  return (
    <>
      <Volver href="/ventas">Ventas</Volver>
      <Encabezado titulo="Nueva venta" descripcion="El stock se descuenta solo al registrar la venta." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Formulario searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Formulario({ searchParams }: { searchParams: PageProps<"/ventas/nueva">["searchParams"] }) {
  await requireStaff();
  const sp = await searchParams;
  const cotizacionId = typeof sp.cotizacion === "string" ? sp.cotizacion : null;
  const [{ customers, engines, parts, lastRate }, settings, q] = await Promise.all([
    saleFormOptions(),
    getSettings(),
    cotizacionId ? quoteForSale(cotizacionId) : Promise.resolve(null),
  ]);

  const inicial: InicialVenta | null = q
    ? {
        cotizacionId: q.id,
        numero: q.number,
        customerId: q.customerId,
        prospecto: { nombre: q.customerName, telefono: q.customerPhone ?? "" },
        moneda: q.currency,
        tc: lastRate ? formatRate(lastRate) : formatRate(q.rateE4),
        lineas: q.lines.map((l) =>
          l.kind === "MOTOR"
            ? { kind: "MOTOR" as const, engineId: l.engineId, precio: texto(l.unitPriceCents), garantia: l.warrantyDays ? String(l.warrantyDays) : "" }
            : {
                kind: "REPUESTO" as const,
                sparePartId: l.sparePartId,
                cantidad: String(l.quantity),
                precio: texto(l.unitPriceCents),
                garantia: l.warrantyDays ? String(l.warrantyDays) : "",
              },
        ),
      }
    : null;

  return (
    <>
      {cotizacionId && !q && <Aviso tono="error">Esa cotización ya no está vigente (se vendió o se anuló). Puede registrar la venta igual.</Aviso>}
      {q && q.lines.length < q.skipped && (
        <Aviso tono="error">Algunas líneas de la cotización ya no tienen stock y no se cargaron.</Aviso>
      )}
      <FormularioVenta
        clientes={customers}
        motores={engines}
        repuestos={parts}
        hoy={todayLaPaz()}
        tcSugerido={lastRate ? formatRate(lastRate) : ""}
        garantiaSugerida={settings.defaultWarrantyDays}
        inicial={inicial}
      />
    </>
  );
}
