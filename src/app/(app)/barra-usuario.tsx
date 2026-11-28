import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/dal";
import { ROLE_LABEL } from "@/lib/labels";
import { BotonSalir } from "./boton-salir";
import { Menu, type MenuItem } from "./menu";

const MENU: Record<string, MenuItem[]> = {
  ADMIN: [
    { href: "/panel", label: "Panel" },
    { href: "/ventas", label: "Ventas" },
    { href: "/cotizaciones", label: "Cotizaciones" },
    { href: "/compras", label: "Compras" },
    { href: "/cuentas", label: "Cuentas" },
    { href: "/garantias", label: "Garantías" },
    { href: "/inventario", label: "Inventario" },
    { href: "/contactos", label: "Contactos" },
    { href: "/reportes", label: "Reportes" },
    { href: "/usuarios", label: "Usuarios" },
    { href: "/ajustes", label: "Ajustes" },
  ],
  VENDEDOR: [
    { href: "/panel", label: "Panel" },
    { href: "/ventas", label: "Ventas" },
    { href: "/cotizaciones", label: "Cotizaciones" },
    { href: "/cuentas", label: "Cuentas" },
    { href: "/garantias", label: "Garantías" },
    { href: "/inventario", label: "Inventario" },
    { href: "/contactos", label: "Contactos" },
  ],
};

export async function BarraUsuario() {
  const session = await getSession();
  if (!session) redirect("/ingresar");
  const role = (session.user as { role?: string }).role ?? "VENDEDOR";

  return (
    <div className="flex items-end justify-between gap-2">
      <Menu items={MENU[role] ?? MENU.VENDEDOR} />
      <div className="flex shrink-0 items-center gap-1 pb-1">
        <Link
          href="/cuenta"
          className="inline-flex min-h-10 flex-col justify-center rounded-md px-2 text-right text-sm leading-tight text-tinta-suave no-underline hover:bg-banco"
        >
          <span className="hidden md:inline">{session.user.name}</span>
          <span className="text-xs">
            <span className="md:hidden">Mi cuenta</span>
            <span className="hidden md:inline">{ROLE_LABEL[role] ?? role}</span>
          </span>
        </Link>
        <BotonSalir />
      </div>
    </div>
  );
}
