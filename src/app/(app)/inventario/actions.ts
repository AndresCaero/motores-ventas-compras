"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/dal";
import { guard, type Result } from "@/lib/result";
import { enteroOpcional, obligatorio, opcional } from "@/lib/validation";

const repuestoSchema = z.object({
  sku: obligatorio("El código", 40).transform((s) => s.toUpperCase()),
  name: obligatorio("El nombre", 120),
  brand: opcional(80),
  compatibleWith: opcional(200),
  minStock: enteroOpcional("Stock mínimo", 0, 100000),
});

/** Alta de un repuesto (entra con stock 0; el stock lo suben las compras). */
export async function crearRepuesto(_prev: Result<unknown> | null, data: FormData): Promise<Result<{ id: string }>> {
  await requireAdmin();
  return guard(async () => {
    const d = repuestoSchema.parse(Object.fromEntries(data));
    const part = await prisma.sparePart.create({ data: { ...d, minStock: d.minStock ?? 0 }, select: { id: true } });
    revalidatePath("/inventario");
    return part;
  });
}
