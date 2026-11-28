import Link from "next/link";
import { ENGINE_STATUS_LABEL } from "@/lib/labels";
import { formatMoney, type Currency } from "@/lib/money/money";

export function Monto({ cents, currency, className = "" }: { cents: number; currency: Currency; className?: string }) {
  return <span className={`cifra whitespace-nowrap ${className}`}>{formatMoney(cents, currency)}</span>;
}

/** El mismo monto en Bs y en USD, uno debajo del otro. */
export function Doble({ bobCents, usdCents, className = "" }: { bobCents: number; usdCents: number; className?: string }) {
  return (
    <span className={`cifra inline-flex flex-col items-end leading-tight whitespace-nowrap ${className}`}>
      <span>{formatMoney(bobCents, "BOB")}</span>
      <span className="text-[0.85em] text-tinta-suave">{formatMoney(usdCents, "USD")}</span>
    </span>
  );
}

const CHIP = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap";

export function EstadoOperacion({ status }: { status: string }) {
  return status === "ANULADA" ? (
    <span className={`${CHIP} bg-alerta-claro text-alerta`}>Anulada</span>
  ) : (
    <span className={`${CHIP} bg-ok-claro text-ok`}>Registrada</span>
  );
}

export function EstadoMotor({ status }: { status: string }) {
  const tone =
    status === "EN_STOCK"
      ? "bg-ok-claro text-ok"
      : status === "VENDIDO"
        ? "bg-banco text-tinta-suave"
        : status === "BAJA"
          ? "bg-alerta-claro text-alerta"
          : "bg-aceite-claro text-aceite-oscuro";
  return <span className={`${CHIP} ${tone}`}>{ENGINE_STATUS_LABEL[status] ?? status}</span>;
}

export function Encabezado({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-balance sm:text-3xl">{titulo}</h1>
        {descripcion && <p className="mt-1 text-pretty text-tinta-suave">{descripcion}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="caja px-5 py-8 text-center text-tinta-suave">{children}</p>;
}

export function Cargando({ alto = "h-64" }: { alto?: string }) {
  return <div className={`${alto} animate-pulse rounded-lg bg-banco`} aria-busy="true" aria-label="Cargando" />;
}

export function Volver({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-tinta-suave hover:text-tinta">
      <span aria-hidden>←</span> {children}
    </Link>
  );
}

/** Contenedor de tabla con desplazamiento horizontal en pantallas chicas. */
export function TablaCaja({ children, etiqueta }: { children: React.ReactNode; etiqueta: string }) {
  return (
    <div className="caja overflow-x-auto" role="region" aria-label={etiqueta} tabIndex={0}>
      {children}
    </div>
  );
}

export function Aviso({ tono = "info", children }: { tono?: "info" | "error" | "ok"; children: React.ReactNode }) {
  const t =
    tono === "error" ? "bg-alerta-claro text-alerta" : tono === "ok" ? "bg-ok-claro text-ok" : "bg-aceite-claro text-aceite-oscuro";
  return (
    <p role={tono === "error" ? "alert" : "status"} className={`rounded-md px-3 py-2 text-sm ${t}`}>
      {children}
    </p>
  );
}
