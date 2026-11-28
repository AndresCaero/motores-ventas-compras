import { convertCents, formatMoney, formatRate, parseRate } from "@/lib/money/money";

// Ejemplo fijo para mostrar cómo se guarda una operación: monto en su
// moneda + tipo de cambio de ese día.
const EJEMPLO_USD_CENTS = 600_000; // 6.000,00 $us
const EJEMPLO_TC = parseRate("6.96");

const LISTO = [
  "Motores por número de motor y repuestos con stock",
  "Proveedores y clientes",
  "Compras y ventas con su moneda y su tipo de cambio",
  "Conversión Bs / USD con redondeo bancario",
];

const PROXIMO = [
  "Registrar compras y ventas desde el celular",
  "Stock que se actualiza solo",
  "Reportes en Excel y PDF en Bs y USD",
];

export default function Inicio() {
  const enBs = convertCents(EJEMPLO_USD_CENTS, "USD", "BOB", EJEMPLO_TC);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-4 py-12 sm:py-16">
      <header className="flex flex-col gap-3">
        <p className="font-mono text-xs tracking-widest text-aceite uppercase">Fase 1 · base lista</p>
        <h1 className="text-3xl font-semibold text-balance sm:text-4xl">Motores · Ventas y compras</h1>
        <p className="text-lg text-pretty text-tinta-suave">
          Compras y ventas de motores y repuestos. Cada operación guarda su moneda y el tipo de cambio de ese
          día, para que el margen salga exacto en bolivianos y en dólares.
        </p>
      </header>

      <section aria-labelledby="ejemplo" className="rounded-lg border border-filete bg-carton p-5">
        <h2 id="ejemplo" className="text-sm font-medium text-tinta-suave">
          Así se guarda una compra
        </h2>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-mono text-sm tabular-nums">
          <dt className="text-tinta-suave">Monto</dt>
          <dd className="text-right">{formatMoney(EJEMPLO_USD_CENTS, "USD")}</dd>
          <dt className="text-tinta-suave">Tipo de cambio</dt>
          <dd className="text-right">{formatRate(EJEMPLO_TC)} Bs por 1 $us</dd>
          <dt className="border-t border-filete pt-2 text-tinta-suave">En bolivianos</dt>
          <dd className="border-t border-filete pt-2 text-right font-semibold">{formatMoney(enBs, "BOB")}</dd>
        </dl>
      </section>

      <div className="grid gap-8 sm:grid-cols-2">
        <section aria-labelledby="listo">
          <h2 id="listo" className="font-semibold">
            Ya está
          </h2>
          <ul className="mt-3 flex flex-col gap-2 text-tinta-suave">
            {LISTO.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden className="text-ok">
                  ✓
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="proximo">
          <h2 id="proximo" className="font-semibold">
            Lo que viene
          </h2>
          <ul className="mt-3 flex flex-col gap-2 text-tinta-suave">
            {PROXIMO.map((item) => (
              <li key={item} className="flex gap-2">
                <span aria-hidden className="text-aceite">
                  →
                </span>
                {item}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
