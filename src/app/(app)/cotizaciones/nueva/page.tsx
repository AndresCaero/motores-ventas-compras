import type { Metadata } from "next";
import { Suspense } from "react";
import { Cargando, Encabezado, Volver } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { todayLaPaz } from "@/lib/fechas";
import { formatRate } from "@/lib/money/money";
import { addDaysToDay } from "@/lib/operations/postventa";
import { getSettings } from "@/lib/operations/postventa-service";
import { saleFormOptions } from "@/lib/queries";
import { FormularioCotizacion } from "./formulario-cotizacion";

export const metadata: Metadata = { title: "Nueva cotización" };

export default function NuevaCotizacionPage() {
  return (
    <>
      <Volver href="/cotizaciones">Cotizaciones</Volver>
      <Encabezado titulo="Nueva cotización" descripcion="Arme la proforma; después la descarga en PDF o la manda por WhatsApp." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Formulario />
      </Suspense>
    </>
  );
}

async function Formulario() {
  await requireStaff();
  const [{ customers, engines, parts, lastRate }, settings] = await Promise.all([saleFormOptions(), getSettings()]);
  const hoy = todayLaPaz();
  return (
    <FormularioCotizacion
      clientes={customers}
      motores={engines}
      repuestos={parts}
      hoy={hoy}
      validaHasta={addDaysToDay(hoy, settings.quoteValidityDays)}
      garantiaSugerida={settings.defaultWarrantyDays}
      tcSugerido={lastRate ? formatRate(lastRate) : ""}
    />
  );
}
