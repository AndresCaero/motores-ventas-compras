"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/dal";
import { annulPayment, annulSale, registerPayment, registerSale } from "@/lib/operations/service";
import { guard, type Result } from "@/lib/result";
import {
  PAYMENT,
  cantidad,
  condicion,
  enteroOpcional,
  fechaOperacion,
  moneda,
  monto,
  obligatorio,
  opcional,
  pagoSchema,
  tipoDeCambio,
} from "@/lib/validation";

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

const ventaSchema = z
  .object({
    customerId: z.string().optional(),
    nuevoCliente: z
      .object({ name: obligatorio("El nombre del cliente", 120), ciNit: opcional(30), phone: opcional(30), city: opcional(60) })
      .optional(),
    fecha: fechaOperacion,
    moneda,
    tc: tipoDeCambio,
    formaPago: z.enum(PAYMENT, { error: "Elija la forma de pago." }),
    notas: opcional(500),
    ...condicion,
    cotizacionId: z.string().optional(),
    lineas: z.array(z.union([lineaMotor, lineaRepuesto])).min(1, "Agregue al menos un motor o un repuesto.").max(100),
  })
  .refine((v) => !!v.customerId || !!v.nuevoCliente, "Elija un cliente o registre uno nuevo.");

export async function registrarVenta(raw: unknown): Promise<Result<{ id: string; number: number }>> {
  const user = await requireStaff();
  return guard(async () => {
    const d = ventaSchema.parse(raw);
    return registerSale(
      {
        customerId: d.customerId || null,
        newCustomer: d.customerId ? null : d.nuevoCliente,
        date: d.fecha,
        currency: d.moneda,
        rateE4: d.tc,
        paymentMethod: d.formaPago,
        notes: d.notas,
        terms: d.condicion,
        dueDate: d.vence,
        downPaymentCents: d.anticipo,
        quoteId: d.cotizacionId || null,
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

export async function anularVenta(id: string, motivo: string): Promise<Result<{ id: string; number: number }>> {
  const user = await requireAdmin();
  return guard(async () => {
    const reason = z.string().trim().min(3, "Escriba el motivo de la anulación.").max(300).parse(motivo);
    return annulSale(z.string().min(1).parse(id), reason, user.id);
  });
}

/** Cobro de una venta (cuenta por cobrar). Lo registra cualquier persona con sesión. */
export async function registrarCobro(saleId: string, raw: unknown): Promise<Result<{ saldoCents: number }>> {
  const user = await requireStaff();
  return guard(async () => {
    const d = pagoSchema.parse(raw);
    const r = await registerPayment(
      "VENTA",
      z.string().min(1).parse(saleId),
      { date: d.fecha, currency: d.moneda, rateE4: d.tc, amountCents: d.monto, method: d.metodo, notes: d.notas },
      user.id,
    );
    revalidatePath(`/ventas/${saleId}`);
    return { saldoCents: r.saldoCents };
  });
}

/** Anular un cobro: solo el administrador. */
export async function anularCobro(paymentId: string, motivo: string): Promise<Result<null>> {
  await requireAdmin();
  return guard(async () => {
    const reason = z.string().trim().min(3, "Escriba el motivo de la anulación.").max(300).parse(motivo);
    await annulPayment("VENTA", z.string().min(1).parse(paymentId), reason);
    return null;
  });
}
