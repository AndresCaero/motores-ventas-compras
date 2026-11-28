"use server";

import { z } from "zod";
import { requireStaff } from "@/lib/dal";
import { annulQuote, createQuote } from "@/lib/operations/postventa-service";
import { guard, type Result } from "@/lib/result";
import { cantidad, enteroOpcional, fechaOperacion, fechaVencimiento, moneda, monto, opcional, tipoDeCambio } from "@/lib/validation";

const lineaMotor = z.object({
  kind: z.literal("MOTOR"),
  engineId: z.string().min(1, "Elija el motor."),
  precio: monto("El precio del motor"),
  garantia: enteroOpcional("Garantía (días)", 0, 3650),
});

const lineaRepuesto = z.object({
  kind: z.literal("REPUESTO"),
  sparePartId: z.string().min(1, "Elija el repuesto."),
  cantidad,
  precio: monto("El precio del repuesto"),
  garantia: enteroOpcional("Garantía (días)", 0, 3650),
});

const cotizacionSchema = z
  .object({
    customerId: z.string().optional(),
    nombre: opcional(120),
    telefono: opcional(30),
    fecha: fechaOperacion,
    validaHasta: fechaVencimiento.refine((d) => d !== null, "Elija hasta cuándo vale la cotización."),
    moneda,
    tc: tipoDeCambio,
    notas: opcional(500),
    lineas: z.array(z.union([lineaMotor, lineaRepuesto])).min(1, "Agregue al menos un motor o un repuesto.").max(100),
  })
  .refine((v) => !!v.customerId || !!v.nombre, "Elija un cliente o escriba el nombre de a quién se cotiza.");

export async function crearCotizacion(raw: unknown): Promise<Result<{ id: string; number: number }>> {
  const user = await requireStaff();
  return guard(async () => {
    const d = cotizacionSchema.parse(raw);
    return createQuote(
      {
        customerId: d.customerId || null,
        customerName: d.nombre,
        customerPhone: d.telefono,
        date: d.fecha,
        validUntil: d.validaHasta!,
        currency: d.moneda,
        rateE4: d.tc,
        notes: d.notas,
        lines: d.lineas.map((l) =>
          l.kind === "MOTOR"
            ? { kind: "MOTOR" as const, engineId: l.engineId, unitPriceCents: l.precio, warrantyDays: l.garantia }
            : { kind: "REPUESTO" as const, sparePartId: l.sparePartId, quantity: l.cantidad, unitPriceCents: l.precio, warrantyDays: l.garantia },
        ),
      },
      user.id,
    );
  });
}

export async function anularCotizacion(id: string, motivo: string): Promise<Result<null>> {
  await requireStaff();
  return guard(async () => {
    z.string().trim().min(3, "Escriba el motivo.").max(300).parse(motivo);
    await annulQuote(z.string().min(1).parse(id));
    return null;
  });
}
