import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando, Doble, Encabezado, Monto, TablaCaja, Vacio } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { balancesData } from "@/lib/queries";
import type { Balances } from "@/lib/reports/balances";

export const metadata: Metadata = { title: "Cuentas" };

export default function CuentasPage() {
  return (
    <>
      <Encabezado
        titulo="Cuentas"
        descripcion="Lo que los clientes deben y lo que se debe a proveedores. Cada saldo está en la moneda de su operación y en Bs y $us con su tipo de cambio."
      />
      <Suspense fallback={<Cargando alto="h-96" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const user = await requireStaff();
  const esAdmin = user.role === "ADMIN";
  const { porCobrar, porPagar } = await balancesData();

  return (
    <div className="space-y-12">
      <Seccion id="por-cobrar" titulo="Por cobrar" quien="Cliente" ruta="/ventas" prefijo="V" datos={porCobrar} vacio="Ningún cliente debe nada." />
      {esAdmin && (
        <Seccion id="por-pagar" titulo="Por pagar" quien="Proveedor" ruta="/compras" prefijo="C" datos={porPagar} vacio="No hay deudas con proveedores." />
      )}
    </div>
  );
}

function Seccion({
  id,
  titulo,
  quien,
  ruta,
  prefijo,
  datos,
  vacio,
}: {
  id: string;
  titulo: string;
  quien: string;
  ruta: string;
  prefijo: string;
  datos: Balances;
  vacio: string;
}) {
  const vencidas = datos.filas.filter((f) => f.vencida).length;
  return (
    <section aria-labelledby={id} className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id={id} className="text-xl font-semibold">
          {titulo}
        </h2>
        <div className="text-right">
          <Doble bobCents={datos.total.bobCents} usdCents={datos.total.usdCents} className="text-xl font-semibold" />
          <p className="text-sm text-tinta-suave">
            {datos.total.cantidad} {datos.total.cantidad === 1 ? "operación" : "operaciones"}
            {vencidas > 0 && <span className="font-semibold text-alerta"> · {vencidas} vencida{vencidas === 1 ? "" : "s"}</span>}
          </p>
        </div>
      </div>

      {datos.filas.length === 0 ? (
        <Vacio>{vacio}</Vacio>
      ) : (
        <>
          <TablaCaja etiqueta={`${titulo} por ${quien.toLowerCase()}`}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>{quien}</th>
                  <th className="num">Operaciones</th>
                  <th className="num">Saldo Bs / $us</th>
                </tr>
              </thead>
              <tbody>
                {datos.porPersona.map((p) => (
                  <tr key={p.nombre}>
                    <td>
                      {p.nombre}
                      {p.vencidas > 0 && <span className="ml-2 text-xs font-semibold text-alerta">{p.vencidas} vencida{p.vencidas === 1 ? "" : "s"}</span>}
                    </td>
                    <td className="num">{p.cantidad}</td>
                    <td className="num">
                      <Doble bobCents={p.saldoBobCents} usdCents={p.saldoUsdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>

          <TablaCaja etiqueta={`${titulo}: detalle`}>
            <table className="tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Fecha</th>
                  <th>{quien}</th>
                  <th>Vence</th>
                  <th className="num">Total</th>
                  <th className="num">Pagado</th>
                  <th className="num">Saldo</th>
                  <th className="num">Saldo Bs / $us</th>
                </tr>
              </thead>
              <tbody>
                {datos.filas.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <Link href={`${ruta}/${f.id}`} className="font-semibold text-aceite-oscuro underline">
                        {prefijo}-{f.numero}
                      </Link>
                    </td>
                    <td className="cifra">{formatDateBo(f.fecha)}</td>
                    <td>{f.nombre}</td>
                    <td className="cifra whitespace-nowrap">
                      {f.vence ? formatDateBo(f.vence) : "—"}
                      {f.vencida && <span className="block text-xs font-semibold text-alerta">vencida</span>}
                    </td>
                    <td className="num">
                      <Monto cents={f.totalCents} currency={f.moneda} />
                    </td>
                    <td className="num">
                      <Monto cents={f.pagadoCents} currency={f.moneda} />
                    </td>
                    <td className="num font-semibold">
                      <Monto cents={f.saldoCents} currency={f.moneda} />
                    </td>
                    <td className="num">
                      <Doble bobCents={f.saldoBobCents} usdCents={f.saldoUsdCents} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaCaja>
        </>
      )}
    </section>
  );
}
