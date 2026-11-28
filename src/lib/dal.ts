import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { Role } from "@/generated/prisma/enums";

/**
 * Capa de acceso a datos (DAL): único lugar donde se lee la sesión.
 * Con Cache Components, quien la use debe estar dentro de un <Suspense>.
 */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Exige sesión iniciada; si no, manda a /ingresar. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/ingresar");
  return session.user as typeof session.user & { role: Role };
}

/** Exige uno de los roles indicados; si no, manda al inicio. */
export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}
