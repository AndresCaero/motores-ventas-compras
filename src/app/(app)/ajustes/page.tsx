import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioSimple } from "@/components/formulario-simple";
import { Cargando, Encabezado } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { getSettings } from "@/lib/operations/postventa-service";
import { guardarAjustes } from "./actions";

export const metadata: Metadata = { title: "Ajustes" };

export default function AjustesPage() {
  return (
    <>
      <Encabezado
        titulo="Ajustes"
        descripcion="Datos del negocio que salen en las cotizaciones y valores que se sugieren al cotizar y vender."
      />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await requireAdmin();
  const s = await getSettings();
  return (
    <div className="max-w-3xl">
      <FormularioSimple
        titulo="Datos del negocio"
        boton="Guardar ajustes"
        exito="Ajustes guardados."
        limpiar={false}
        accion={guardarAjustes}
        campos={[
          { name: "name", label: "Nombre del negocio", required: true, ancho: "completo", defaultValue: s.name },
          { name: "nit", label: "NIT", defaultValue: s.nit ?? "" },
          { name: "phone", label: "Teléfono / WhatsApp", type: "tel", inputMode: "tel", defaultValue: s.phone ?? "" },
          { name: "address", label: "Dirección", defaultValue: s.address ?? "" },
          { name: "city", label: "Ciudad", defaultValue: s.city ?? "" },
          {
            name: "quoteValidityDays",
            label: "Vigencia de cotizaciones (días)",
            required: true,
            inputMode: "numeric",
            defaultValue: String(s.quoteValidityDays),
          },
          {
            name: "defaultWarrantyDays",
            label: "Garantía sugerida por motor (días)",
            required: true,
            inputMode: "numeric",
            defaultValue: String(s.defaultWarrantyDays),
            ayuda: "Se propone al cotizar y vender un motor; se puede cambiar en cada línea. 0 = sin garantía.",
          },
          {
            name: "quoteFooter",
            label: "Nota al pie de las cotizaciones",
            ancho: "completo",
            defaultValue: s.quoteFooter ?? "",
            ayuda: "Por ejemplo: formas de pago, cuentas bancarias o condiciones de la garantía.",
          },
        ]}
      />
    </div>
  );
}
