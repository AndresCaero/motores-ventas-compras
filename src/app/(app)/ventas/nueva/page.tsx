import type { Metadata } from "next";
import { Suspense } from "react";
import { Cargando, Encabezado, Volver } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { todayLaPaz } from "@/lib/fechas";
import { formatRate } from "@/lib/money/money";
import { saleFormOptions } from "@/lib/queries";
import { FormularioVenta } from "./formulario-venta";

export const metadata: Metadata = { title: "Nueva venta" };

export default function NuevaVentaPage() {
  return (
    <>
      <Volver href="/ventas">Ventas</Volver>
      <Encabezado titulo="Nueva venta" descripcion="El stock se descuenta solo al registrar la venta." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Formulario />
      </Suspense>
    </>
  );
}

async function Formulario() {
  await requireStaff();
  const { customers, engines, parts, lastRate } = await saleFormOptions();
  return (
    <FormularioVenta
      clientes={customers}
      motores={engines}
      repuestos={parts}
      hoy={todayLaPaz()}
      tcSugerido={lastRate ? formatRate(lastRate) : ""}
    />
  );
}
