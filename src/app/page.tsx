import Link from "next/link";
import { convertCents, formatMoney, formatRate, parseRate } from "@/lib/money/money";

// Ejemplo fijo para mostrar cómo se guarda una operación: monto en su
// moneda + tipo de cambio de ese día.
const EJEMPLO_USD_CENTS = 600_000; // 6.000,00 $us
const EJEMPLO_TC = parseRate("6.96");

const FUNCIONES = [
  "Compras y ventas de motores y repuestos, cada una con su tipo de cambio",
  "Stock que se actualiza solo y costo de cada motor",
  "Margen real en bolivianos y en dólares",
  "Reportes del mes en Excel y PDF",
];

export default function Inicio() {
  const enBs = convertCents(EJEMPLO_USD_CENTS, "USD", "BOB", EJEMPLO_TC);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-10 px-4 py-12 sm:py-16">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs tracking-widest text-aceite uppercase">Motores y repuestos</p>
        <h1 className="text-3xl font-semibold text-balance sm:text-4xl">Motores · Ventas y compras</h1>
        <p className="text-lg text-pretty text-tinta-suave">
          Cada operación guarda su moneda y el tipo de cambio de ese día, para que el margen salga exacto en bolivianos y en
          dólares.
        </p>
        <div className="mt-2">
          <Link href="/ingresar" className="boton boton-acento px-6">
            Ingresar
          </Link>
        </div>
      </header>

      <section aria-labelledby="ejemplo" className="caja p-5">
        <h2 id="ejemplo" className="text-sm font-medium text-tinta-suave">
          Así se guarda una compra
        </h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-mono text-sm tabular-nums">
          <dt className="text-tinta-suave">Monto</dt>
          <dd className="text-right">{formatMoney(EJEMPLO_USD_CENTS, "USD")}</dd>
          <dt className="text-tinta-suave">Tipo de cambio</dt>
          <dd className="text-right">{formatRate(EJEMPLO_TC)} Bs por 1 $us</dd>
          <div className="col-span-2 grid grid-cols-subgrid border-t border-filete pt-2">
            <dt className="text-tinta-suave">En bolivianos</dt>
            <dd className="text-right font-semibold">{formatMoney(enBs, "BOB")}</dd>
          </div>
        </dl>
      </section>

      <ul className="grid gap-2 text-tinta-suave sm:grid-cols-2">
        {FUNCIONES.map((f) => (
          <li key={f} className="flex gap-2">
            <span aria-hidden className="text-ok">
              ✓
            </span>
            {f}
          </li>
        ))}
      </ul>
    </main>
  );
}
