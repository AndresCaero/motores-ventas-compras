import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioSimple } from "@/components/formulario-simple";
import { Cargando, Encabezado, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { contacts } from "@/lib/queries";
import { crearCliente, crearProveedor } from "./actions";

export const metadata: Metadata = { title: "Contactos" };

export default function ContactosPage() {
  return (
    <>
      <Encabezado titulo="Contactos" descripcion="Proveedores a los que se compra y clientes a los que se vende." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const user = await requireStaff();
  const esAdmin = user.role === "ADMIN";
  const { suppliers, customers } = await contacts();

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section aria-labelledby="clientes" className="space-y-4">
        <h2 id="clientes" className="text-xl font-semibold">
          Clientes ({customers.length})
        </h2>
        {customers.length === 0 ? (
          <Vacio>Todavía no hay clientes.</Vacio>
        ) : (
          <TablaCaja etiqueta="Clientes">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>CI / NIT</th>
                  <th>Teléfono</th>
                  <th className="num">Ventas</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td>
                      {c.name}
                      {c.city && <span className="block text-sm text-tinta-suave">{c.city}</span>}
                    </td>
                    <td className="cifra">{c.ciNit ?? "—"}</td>
                    <td className="cifra whitespace-nowrap">{c.phone ?? "—"}</td>
                    <td className="num">{c._count.sales}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>
        )}
        <FormularioSimple
          titulo="Nuevo cliente"
          boton="Guardar cliente"
          exito="Cliente guardado."
          accion={crearCliente}
          campos={[
            { name: "name", label: "Nombre", required: true, ancho: "completo" },
            { name: "ciNit", label: "CI o NIT" },
            { name: "phone", label: "Teléfono", type: "tel", inputMode: "tel" },
            { name: "city", label: "Ciudad" },
          ]}
        />
      </section>

      <section aria-labelledby="proveedores" className="space-y-4">
        <h2 id="proveedores" className="text-xl font-semibold">
          Proveedores ({suppliers.length})
        </h2>
        {suppliers.length === 0 ? (
          <Vacio>Todavía no hay proveedores.</Vacio>
        ) : (
          <TablaCaja etiqueta="Proveedores">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>NIT</th>
                  <th>Teléfono</th>
                  <th className="num">Compras</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td>
                      {s.name}
                      {(s.city || s.country) && (
                        <span className="block text-sm text-tinta-suave">{[s.city, s.country].filter(Boolean).join(", ")}</span>
                      )}
                    </td>
                    <td className="cifra">{s.nit ?? "—"}</td>
                    <td className="cifra whitespace-nowrap">{s.phone ?? "—"}</td>
                    <td className="num">{s._count.purchases}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>
        )}
        {esAdmin && (
          <FormularioSimple
            titulo="Nuevo proveedor"
            boton="Guardar proveedor"
            exito="Proveedor guardado."
            accion={crearProveedor}
            campos={[
              { name: "name", label: "Nombre", required: true, ancho: "completo" },
              { name: "nit", label: "NIT" },
              { name: "phone", label: "Teléfono", type: "tel", inputMode: "tel" },
              { name: "city", label: "Ciudad" },
              { name: "country", label: "País" },
            ]}
          />
        )}
      </section>
    </div>
  );
}
