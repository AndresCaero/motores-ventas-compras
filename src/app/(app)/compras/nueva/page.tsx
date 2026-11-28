import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando, Encabezado, Vacio, Volver } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { todayLaPaz } from "@/lib/fechas";
import { formatRate } from "@/lib/money/money";
import { purchaseFormOptions } from "@/lib/queries";
import { FormularioCompra } from "./formulario-compra";

export const metadata: Metadata = { title: "Nueva compra" };

export default function NuevaCompraPage() {
  return (
    <>
      <Volver href="/compras">Compras</Volver>
      <Encabezado titulo="Nueva compra" descripcion="Registre la compra con la moneda y el tipo de cambio de este día." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Formulario />
      </Suspense>
    </>
  );
}

async function Formulario() {
  await requireAdmin();
  const { suppliers, parts, lastRate } = await purchaseFormOptions();
  if (suppliers.length === 0) {
    return (
      <Vacio>
        Primero registre un proveedor en{" "}
        <Link href="/contactos" className="font-semibold text-aceite-oscuro underline">
          Contactos
        </Link>
        .
      </Vacio>
    );
  }
  return (
    <FormularioCompra
      proveedores={suppliers}
      repuestos={parts}
      hoy={todayLaPaz()}
      tcSugerido={lastRate ? formatRate(lastRate) : ""}
    />
  );
}
