import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormularioSimple } from "@/components/formulario-simple";
import { Cargando, Doble, Encabezado, EstadoMotor, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { CONDITION_LABEL, FUEL_LABEL } from "@/lib/labels";
import { lineSubtotalCents } from "@/lib/money/money";
import { inventory } from "@/lib/queries";
import { crearRepuesto } from "./actions";

export const metadata: Metadata = { title: "Inventario" };

const FILTROS = [
  { key: "EN_STOCK", label: "En stock" },
  { key: "VENDIDO", label: "Vendidos" },
  { key: "todos", label: "Todos" },
] as const;

export default function InventarioPage({ searchParams }: PageProps<"/inventario">) {
  return (
    <>
      <Encabezado titulo="Inventario" descripcion="Motores por número de motor y repuestos con su stock." />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/inventario">["searchParams"] }) {
  const user = await requireStaff();
  const esAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const estado = FILTROS.some((f) => f.key === sp.estado) ? (sp.estado as string) : "EN_STOCK";
  const { engines, parts, valuation } = await inventory();
  const motores = estado === "todos" ? engines : engines.filter((e) => e.status === estado);

  return (
    <div className="space-y-10">
      {esAdmin && (
        <dl className="caja grid gap-px overflow-hidden bg-filete sm:grid-cols-3">
          {[
            { k: `Motores en stock (${valuation.motores.cantidad})`, v: valuation.motores },
            { k: `Repuestos (${valuation.repuestos.unidades} unidades)`, v: valuation.repuestos },
            { k: "Stock total a costo", v: valuation.total },
          ].map((d) => (
            <div key={d.k} className="bg-carton px-5 py-4">
              <dt className="text-sm font-semibold text-tinta-suave">{d.k}</dt>
              <dd className="mt-1 text-xl font-semibold">
                <Doble bobCents={d.v.bobCents} usdCents={d.v.usdCents} className="items-start" />
              </dd>
            </div>
          ))}
        </dl>
      )}

      <section aria-labelledby="motores" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="motores" className="text-xl font-semibold">
            Motores
          </h2>
          <nav aria-label="Filtrar motores" className="flex gap-1">
            {FILTROS.map((f) => (
              <Link
                key={f.key}
                href={`/inventario?estado=${f.key}`}
                aria-current={estado === f.key ? "page" : undefined}
                className={`boton min-h-9 px-3 py-1 text-sm ${estado === f.key ? "boton-primario" : "boton-linea"}`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
        </div>
        {motores.length === 0 ? (
          <Vacio>No hay motores en esta lista.</Vacio>
        ) : (
          <TablaCaja etiqueta="Motores">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Motor</th>
                  <th>N.º de motor</th>
                  <th>Datos</th>
                  <th>Estado</th>
                  {esAdmin && <th className="num">Costo</th>}
                  {esAdmin && <th>Compra</th>}
                </tr>
              </thead>
              <tbody>
                {motores.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <span className="font-semibold">
                        {e.brand} {e.code}
                      </span>
                      <span className="block text-sm text-tinta-suave">{e.model}</span>
                    </td>
                    <td className="cifra">{e.serialNumber}</td>
                    <td className="text-sm">
                      {FUEL_LABEL[e.fuel]} · {CONDITION_LABEL[e.condition]}
                      {e.year ? ` · ${e.year}` : ""}
                      {e.displacementCc ? ` · ${e.displacementCc} cm³` : ""}
                      {e.compatibleVehicles && <span className="block text-tinta-suave">{e.compatibleVehicles}</span>}
                    </td>
                    <td>
                      <EstadoMotor status={e.status} />
                    </td>
                    {esAdmin && (
                      <td className="num">{e.costBoth ? <Doble bobCents={e.costBoth.bobCents} usdCents={e.costBoth.usdCents} /> : "—"}</td>
                    )}
                    {esAdmin && (
                      <td>
                        {e.purchaseItem ? (
                          <Link href={`/compras/${e.purchaseItem.purchase.id}`} className="text-aceite-oscuro underline">
                            C-{e.purchaseItem.purchase.number}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>
        )}
      </section>

      <section aria-labelledby="repuestos" className="space-y-4">
        <h2 id="repuestos" className="text-xl font-semibold">
          Repuestos
        </h2>
        {parts.length === 0 ? (
          <Vacio>Todavía no hay repuestos. Se cargan aquí abajo o al registrar una compra.</Vacio>
        ) : (
          <TablaCaja etiqueta="Repuestos">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Repuesto</th>
                  <th className="num">Stock</th>
                  <th className="num">Mínimo</th>
                  {esAdmin && <th className="num">Costo promedio</th>}
                  {esAdmin && <th className="num">Valor del stock</th>}
                </tr>
              </thead>
              <tbody>
                {parts.map((p) => {
                  const bajo = p.stock <= p.minStock;
                  return (
                    <tr key={p.id}>
                      <td className="cifra font-semibold">{p.sku}</td>
                      <td>
                        {p.name}
                        <span className="block text-sm text-tinta-suave">
                          {[p.brand, p.compatibleWith].filter(Boolean).join(" · ")}
                        </span>
                      </td>
                      <td className={`num font-semibold ${bajo ? "text-alerta" : ""}`}>
                        {p.stock}
                        {bajo && <span className="block text-xs font-normal">bajo el mínimo</span>}
                      </td>
                      <td className="num">{p.minStock}</td>
                      {esAdmin && (
                        <td className="num">
                          <Doble bobCents={p.avgCostBobCents} usdCents={p.avgCostUsdCents} />
                        </td>
                      )}
                      {esAdmin && (
                        <td className="num">
                          <Doble
                            bobCents={p.stock > 0 ? lineSubtotalCents(p.stock, p.avgCostBobCents) : 0}
                            usdCents={p.stock > 0 ? lineSubtotalCents(p.stock, p.avgCostUsdCents) : 0}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TablaCaja>
        )}
        {esAdmin && (
          <FormularioSimple
            titulo="Nuevo repuesto"
            boton="Guardar repuesto"
            exito="Repuesto guardado. El stock entra con las compras."
            accion={crearRepuesto}
            campos={[
              { name: "sku", label: "Código", required: true },
              { name: "name", label: "Nombre", required: true },
              { name: "brand", label: "Marca" },
              { name: "compatibleWith", label: "Compatible con" },
              { name: "minStock", label: "Stock mínimo", inputMode: "numeric" },
            ]}
          />
        )}
      </section>
    </div>
  );
}
