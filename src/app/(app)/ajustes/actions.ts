"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/dal";
import { updateSettings } from "@/lib/operations/postventa-service";
import { guard, type Result } from "@/lib/result";
import { obligatorio, opcional } from "@/lib/validation";

const dias = (campo: string, min: number, max: number) =>
  z.coerce
    .number({ error: `${campo}: escriba un número.` })
    .int(`${campo}: escriba un número entero.`)
    .min(min, `${campo}: mínimo ${min}.`)
    .max(max, `${campo}: máximo ${max}.`);

const ajustesSchema = z.object({
  name: obligatorio("El nombre del negocio", 120),
  nit: opcional(30),
  phone: opcional(40),
  address: opcional(160),
  city: opcional(60),
  quoteValidityDays: dias("Vigencia de cotizaciones", 1, 365),
  defaultWarrantyDays: dias("Garantía por defecto", 0, 3650),
  quoteFooter: opcional(400),
});

export async function guardarAjustes(_prev: Result<unknown> | null, data: FormData): Promise<Result<null>> {
  await requireAdmin();
  return guard(async () => {
    await updateSettings(ajustesSchema.parse(Object.fromEntries(data)));
    revalidatePath("/ajustes");
    return null;
  });
}
