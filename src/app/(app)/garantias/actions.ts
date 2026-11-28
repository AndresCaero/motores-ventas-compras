"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/dal";
import { registerClaim, resolveClaim } from "@/lib/operations/postventa-service";
import { guard, type Result } from "@/lib/result";
import { fechaOperacion } from "@/lib/validation";

const reclamoSchema = z.object({
  fecha: fechaOperacion,
  descripcion: z.string().trim().min(5, "Describa el reclamo (al menos 5 letras).").max(500),
});

/** Registrar un reclamo de garantía: cualquier persona con sesión. */
export async function registrarReclamo(saleItemId: string, raw: unknown): Promise<Result<null>> {
  const user = await requireStaff();
  return guard(async () => {
    const d = reclamoSchema.parse(raw);
    await registerClaim(z.string().min(1).parse(saleItemId), { date: d.fecha, description: d.descripcion }, user.id);
    revalidatePath("/garantias");
    return null;
  });
}

/** Cerrar un reclamo con su resolución: solo el administrador. */
export async function resolverReclamo(claimId: string, resolucion: string): Promise<Result<null>> {
  await requireAdmin();
  return guard(async () => {
    await resolveClaim(z.string().min(1).parse(claimId), z.string().max(500).parse(resolucion));
    revalidatePath("/garantias");
    return null;
  });
}
