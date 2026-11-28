import type { Metadata } from "next";
import Link from "next/link";
import { FormularioIngreso } from "./formulario-ingreso";

export const metadata: Metadata = { title: "Ingresar" };

export default function IngresarPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-4 py-12">
      <section aria-labelledby="titulo-ingreso" className="caja w-full max-w-sm">
        <div className="border-b border-filete px-6 pt-6 pb-4">
          <Link href="/" className="font-mono text-xs tracking-widest text-aceite uppercase no-underline">
            Motores · Ventas y compras
          </Link>
          <h1 id="titulo-ingreso" className="mt-2 text-2xl font-semibold">
            Ingresar
          </h1>
          <p className="mt-1 text-sm text-tinta-suave">Use el correo y la contraseña que le dio el administrador.</p>
        </div>
        <div className="px-6 py-6">
          <FormularioIngreso />
        </div>
      </section>
    </main>
  );
}
