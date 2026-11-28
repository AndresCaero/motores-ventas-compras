"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin, requireStaff } from "@/lib/dal";
import { guard, type Result } from "@/lib/result";
import { obligatorio, opcional } from "@/lib/validation";

const proveedorSchema = z.object({
  name: obligatorio("El nombre", 120),
  nit: opcional(30),
  phone: opcional(30),
  city: opcional(60),
  country: opcional(60),
});

const clienteSchema = z.object({
  name: obligatorio("El nombre", 120),
  ciNit: opcional(30),
  phone: opcional(30),
  city: opcional(60),
});

export async function crearProveedor(_prev: Result<unknown> | null, data: FormData): Promise<Result<{ id: string }>> {
  await requireAdmin();
  return guard(async () => {
    const d = proveedorSchema.parse(Object.fromEntries(data));
    const s = await prisma.supplier.create({ data: d, select: { id: true } });
    revalidatePath("/contactos");
    return s;
  });
}

export async function crearCliente(_prev: Result<unknown> | null, data: FormData): Promise<Result<{ id: string }>> {
  await requireStaff();
  return guard(async () => {
    const d = clienteSchema.parse(Object.fromEntries(data));
    const c = await prisma.customer.create({ data: d, select: { id: true } });
    revalidatePath("/contactos");
    return c;
  });
}
