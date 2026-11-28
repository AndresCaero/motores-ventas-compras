import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando, Encabezado, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo, todayLaPaz } from "@/lib/fechas";
import { warrantyStatus, type WarrantyStatus } from "@/lib/operations/postventa";
import { warrantiesData } from "@/lib/queries";
import { registrarReclamo, resolverReclamo } from "./actions";
import { Reclamos } from "./reclamos";

export const metadata: Metadata = { title: "Garantías" };

const fechaBo = (d: string) => d.split("-").reverse().join("/");

type Item = Awaited<ReturnType<typeof warrantiesData>>[number] & { g: WarrantyStatus };

export default function GarantiasPage() {
  return (
    <>
      <Encabezado
        titulo="Garantías"
        descripcion="Motores y repuestos vendidos con garantía: hasta cuándo vale y los reclamos de cada uno."
      />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const user = await requireStaff();
  const hoy = todayLaPaz();
  const items = (await warrantiesData()).map((i) => ({ ...i, g: warrantyStatus(i.sale.date, i.warrantyDays, hoy)! }));
  const abiertos = items.reduce((n, i) => n + i.claims.filter((c) => c.status === "ABIERTO").length, 0);
  const vigentes = items.filter((i) => i.g.vigente);
  const vencidas = items.filter((i) => !i.g.vigente);

  if (items.length === 0) return <Vacio>Todavía no se vendió nada con garantía. La garantía se pone en cada motor al vender.</Vacio>;

  return (
    <div className="space-y-10">
      {abiertos > 0 && (
        <p role="status" className="rounded-md bg-alerta-claro px-4 py-3 font-semibold text-alerta">
          {abiertos} reclamo{abiertos === 1 ? "" : "s"} abierto{abiertos === 1 ? "" : "s"}.
        </p>
      )}
      <Lista titulo="Vigentes" filas={vigentes} hoy={hoy} esAdmin={user.role === "ADMIN"} />
      <Lista titulo="Vencidas" filas={vencidas} hoy={hoy} esAdmin={user.role === "ADMIN"} />
    </div>
  );
}

function Lista({ titulo, filas, hoy, esAdmin }: { titulo: string; filas: Item[]; hoy: string; esAdmin: boolean }) {
  return (
    <section className="space-y-3" aria-label={titulo}>
      <h2 className="text-xl font-semibold">
        {titulo} ({filas.length})
      </h2>
      {filas.length === 0 ? (
        <Vacio>Ninguna.</Vacio>
      ) : (
        <ul className="space-y-3">
          {filas.map((i) => (
            <li key={i.id} className="caja grid gap-4 p-4 md:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="font-semibold">
                  {i.engine ? `Motor ${i.engine.brand} ${i.engine.code} · n.º ${i.engine.serialNumber}` : `${i.sparePart?.name} (${i.sparePart?.sku})`}
                </p>
                <p className="text-sm text-tinta-suave">
                  {i.sale.customer.name}
                  {i.sale.customer.phone ? ` · ${i.sale.customer.phone}` : ""} ·{" "}
                  <Link href={`/ventas/${i.sale.id}`} className="text-aceite-oscuro underline">
                    V-{i.sale.number}
                  </Link>{" "}
                  del {formatDateBo(i.sale.date)}
                </p>
                <p className={`mt-1 text-sm font-semibold ${i.g.vigente ? "text-ok" : "text-tinta-suave"}`}>
                  {i.warrantyDays} días · {i.g.vigente ? `vigente hasta el ${fechaBo(i.g.vence)} (quedan ${i.g.diasRestantes})` : `venció el ${fechaBo(i.g.vence)}`}
                </p>
              </div>
              <Reclamos
                saleItemId={i.id}
                vigente={i.g.vigente}
                hoy={hoy}
                puedeResolver={esAdmin}
                registrar={registrarReclamo}
                resolver={resolverReclamo}
                reclamos={i.claims.map((c) => ({
                  id: c.id,
                  fecha: formatDateBo(c.date),
                  descripcion: c.description,
                  resuelto: c.status === "RESUELTO",
                  resolucion: c.resolution,
                  registradoPor: c.createdBy.name,
                }))}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
