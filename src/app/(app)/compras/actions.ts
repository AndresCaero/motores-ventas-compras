"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/dal";
import { annulPayment, annulPurchase, registerPayment, registerPurchase } from "@/lib/operations/service";
import { guard, type Result } from "@/lib/result";
import {
  CONDITION,
  EXTRA_TYPES,
  FUEL,
  PAYMENT,
  condicion,
  pagoSchema,
  cantidad,
  enteroOpcional,
  fechaOperacion,
  moneda,
  monto,
  obligatorio,
  opcional,
  tipoDeCambio,
} from "@/lib/validation";

const lineaMotor = z.object({
  kind: z.literal("MOTOR"),
  costo: monto("El costo del motor"),
  motor: z.object({
    serialNumber: obligatorio("El número de motor", 60),
    code: obligatorio("El código del motor", 40),
    brand: obligatorio("La marca", 60),
    model: obligatorio("El modelo", 80),
    displacementCc: enteroOpcional("Cilindrada", 50, 20000),
    fuel: z.enum(FUEL, { error: "Elija el combustible." }),
    year: enteroOpcional("Año", 1950, 2100),
    compatibleVehicles: opcional(200),
    condition: z.enum(CONDITION, { error: "Elija el estado del motor." }),
    notes: opcional(300),
  }),
});

const lineaRepuesto = z
  .object({
    kind: z.literal("REPUESTO"),
    cantidad,
    costo: monto("El costo del repuesto"),
    sparePartId: z.string().optional(),
    nuevo: z
      .object({
        sku: obligatorio("El código del repuesto nuevo", 40),
        name: obligatorio("El nombre del repuesto nuevo", 120),
        brand: opcional(80),
        compatibleWith: opcional(200),
        minStock: enteroOpcional("Stock mínimo", 0, 100000),
      })
      .optional(),
  })
  .refine((l) => !!l.sparePartId || !!l.nuevo, "Elija un repuesto de la lista o cargue uno nuevo.");

const costoExtra = z.object({
  tipo: z.enum(EXTRA_TYPES, { error: "Elija el tipo de costo adicional." }),
  descripcion: opcional(120),
  moneda,
  tc: tipoDeCambio,
  monto: monto("El costo adicional"),
});

const compraSchema = z.object({
  supplierId: z.string().min(1, "Elija el proveedor."),
  fecha: fechaOperacion,
  moneda,
  tc: tipoDeCambio,
  notas: opcional(500),
  ...condicion,
  formaPago: z.enum(PAYMENT, { error: "Elija la forma de pago." }),
  lineas: z.array(z.union([lineaMotor, lineaRepuesto])).min(1, "Agregue al menos un motor o un repuesto.").max(100),
  extras: z.array(costoExtra).max(20).default([]),
});

export async function registrarCompra(raw: unknown): Promise<Result<{ id: string; number: number }>> {
  const user = await requireAdmin();
  return guard(async () => {
    const d = compraSchema.parse(raw);
    return registerPurchase(
      {
        supplierId: d.supplierId,
        date: d.fecha,
        currency: d.moneda,
        rateE4: d.tc,
        notes: d.notas,
        terms: d.condicion,
        dueDate: d.vence,
        downPaymentCents: d.anticipo,
        paymentMethod: d.formaPago,
        extras: d.extras.map((x) => ({ type: x.tipo, description: x.descripcion, currency: x.moneda, rateE4: x.tc, amountCents: x.monto })),
        lines: d.lineas.map((l) =>
          l.kind === "MOTOR"
            ? { kind: "MOTOR" as const, unitCostCents: l.costo, engine: l.motor }
            : {
                kind: "REPUESTO" as const,
                quantity: l.cantidad,
                unitCostCents: l.costo,
                sparePartId: l.sparePartId || null,
                newPart: !l.sparePartId && l.nuevo ? { ...l.nuevo, minStock: l.nuevo.minStock ?? 0 } : null,
              },
        ),
      },
      user.id,
    );
  });
}

export async function anularCompra(id: string, motivo: string): Promise<Result<{ id: string; number: number }>> {
  const user = await requireAdmin();
  return guard(async () => {
    const reason = z.string().trim().min(3, "Escriba el motivo de la anulación.").max(300).parse(motivo);
    return annulPurchase(z.string().min(1).parse(id), reason, user.id);
  });
}

/** Pago a un proveedor (cuenta por pagar). */
export async function registrarPagoCompra(purchaseId: string, raw: unknown): Promise<Result<{ saldoCents: number }>> {
  const user = await requireAdmin();
  return guard(async () => {
    const d = pagoSchema.parse(raw);
    const r = await registerPayment(
      "COMPRA",
      z.string().min(1).parse(purchaseId),
      { date: d.fecha, currency: d.moneda, rateE4: d.tc, amountCents: d.monto, method: d.metodo, notes: d.notas },
      user.id,
    );
    revalidatePath(`/compras/${purchaseId}`);
    return { saldoCents: r.saldoCents };
  });
}

export async function anularPagoCompra(paymentId: string, motivo: string): Promise<Result<null>> {
  await requireAdmin();
  return guard(async () => {
    const reason = z.string().trim().min(3, "Escriba el motivo de la anulación.").max(300).parse(motivo);
    await annulPayment("COMPRA", z.string().min(1).parse(paymentId), reason);
    return null;
  });
}
