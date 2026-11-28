import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { DateInputError } from "@/lib/fechas";
import { MoneyError } from "@/lib/money/money";
import { OperationError } from "@/lib/operations/rules";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Ejecuta una acción y traduce los errores esperables a un mensaje para la
 * persona. Llamar `requireRole` FUERA de guard: su `redirect()` debe propagarse.
 */
export async function guard<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof OperationError || e instanceof MoneyError || e instanceof DateInputError) {
      return { ok: false, error: e.message };
    }
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Datos inválidos." };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return { ok: false, error: "Ya existe un registro con ese dato (código, número, CI/NIT o correo)." };
    }
    console.error(e);
    return { ok: false, error: "Ocurrió un error inesperado. Inténtelo de nuevo." };
  }
}
