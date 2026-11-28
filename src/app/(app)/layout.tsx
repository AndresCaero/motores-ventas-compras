import { Suspense } from "react";
import Link from "next/link";
import { BarraUsuario } from "./barra-usuario";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-filete bg-carton">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-3 sm:px-6">
          <Link href="/panel" className="font-mono text-xs font-semibold tracking-widest text-aceite uppercase no-underline">
            Motores · Ventas y compras
          </Link>
          <Suspense fallback={<div className="h-12 w-full animate-pulse rounded bg-banco" />}>
            <BarraUsuario />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
