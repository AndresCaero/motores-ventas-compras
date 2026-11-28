import type { Metadata } from "next";
import { Suspense } from "react";
import { Cargando, Encabezado } from "@/components/ui";
import { requireStaff } from "@/lib/dal";
import { ROLE_LABEL } from "@/lib/labels";
import { CambiarContrasena } from "./cambiar-contrasena";

export const metadata: Metadata = { title: "Mi cuenta" };

export default function CuentaPage() {
  return (
    <>
      <Encabezado titulo="Mi cuenta" />
      <Suspense fallback={<Cargando alto="h-72" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const user = await requireStaff();
  return (
    <div className="grid max-w-3xl gap-6 md:grid-cols-[1fr_1.4fr]">
      <dl className="caja space-y-3 p-5">
        <div>
          <dt className="text-sm font-semibold text-tinta-suave">Nombre</dt>
          <dd>{user.name}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-tinta-suave">Correo</dt>
          <dd className="break-all">{user.email}</dd>
        </div>
        <div>
          <dt className="text-sm font-semibold text-tinta-suave">Rol</dt>
          <dd>{ROLE_LABEL[user.role] ?? user.role}</dd>
        </div>
      </dl>
      <CambiarContrasena />
    </div>
  );
}
