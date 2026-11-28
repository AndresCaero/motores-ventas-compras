import type { Metadata } from "next";
import { Suspense } from "react";
import { FormularioSimple } from "@/components/formulario-simple";
import { Cargando, Encabezado, TablaCaja } from "@/components/ui";
import { requireAdmin } from "@/lib/dal";
import { formatDateBo } from "@/lib/fechas";
import { ROLE_LABEL } from "@/lib/labels";
import { listUsers } from "@/lib/queries";
import { crearUsuario } from "./actions";

export const metadata: Metadata = { title: "Usuarios" };

export default function UsuariosPage() {
  return (
    <>
      <Encabezado
        titulo="Usuarios"
        descripcion="Quién puede entrar al sistema. El vendedor registra ventas; el administrador ve costos, compras y reportes."
      />
      <Suspense fallback={<Cargando />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  await requireAdmin();
  const users = await listUsers();
  return (
    <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
      <TablaCaja etiqueta="Usuarios">
        <table className="tabla">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Correo</th>
              <th>Rol</th>
              <th>Desde</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td className="break-all">{u.email}</td>
                <td>{ROLE_LABEL[u.role]}</td>
                <td className="cifra">{formatDateBo(u.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCaja>
      <FormularioSimple
        titulo="Nuevo usuario"
        boton="Crear usuario"
        exito="Usuario creado. Pásele su correo y contraseña."
        accion={crearUsuario}
        campos={[
          { name: "name", label: "Nombre", required: true, ancho: "completo" },
          { name: "email", label: "Correo", type: "email", inputMode: "email", required: true, autoComplete: "off", ancho: "completo" },
          { name: "role", label: "Rol", required: true, options: { VENDEDOR: "Vendedor", ADMIN: "Administrador" } },
          { name: "password", label: "Contraseña (mín. 8)", type: "password", required: true, autoComplete: "new-password" },
        ]}
      />
    </div>
  );
}
