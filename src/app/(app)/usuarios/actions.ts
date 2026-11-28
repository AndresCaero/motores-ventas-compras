"use server";

import { revalidatePath } from "next/cache";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/dal";
import { guard, type Result } from "@/lib/result";
import { obligatorio } from "@/lib/validation";

const usuarioSchema = z.object({
  name: obligatorio("El nombre", 120),
  email: z.email("Escriba un correo válido.").transform((e) => e.trim().toLowerCase()),
  role: z.enum(["ADMIN", "VENDEDOR"], { error: "Elija el rol." }),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(128),
});

/**
 * El administrador crea las cuentas (no hay registro público). La contraseña se
 * guarda con el mismo hash que usa Better Auth para iniciar sesión.
 */
export async function crearUsuario(_prev: Result<unknown> | null, data: FormData): Promise<Result<{ id: string }>> {
  await requireAdmin();
  return guard(async () => {
    const d = usuarioSchema.parse(Object.fromEntries(data));
    const id = crypto.randomUUID();
    const user = await prisma.user.create({
      data: {
        id,
        name: d.name,
        email: d.email,
        role: d.role,
        emailVerified: true,
        accounts: {
          create: { id: crypto.randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(d.password) },
        },
      },
      select: { id: true },
    });
    revalidatePath("/usuarios");
    return user;
  });
}
