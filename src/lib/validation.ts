/**
 * Validación de formularios (zod). Los montos llegan como texto ("1250,50")
 * y salen en centavos; el tipo de cambio sale en diezmilésimas; la fecha sale
 * como instante (hora de Bolivia). Nunca pasan por `float`.
 */
import { z } from "zod";
import { operationDate, parseDateInput } from "@/lib/fechas";
import { parseAmountToCents, parseRate, validateExchangeRate } from "@/lib/money/money";

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Dato inválido.");

export const monto = (campo = "El monto") =>
  z.string({ error: `${campo} es obligatorio.` }).transform((value, ctx) => {
    try {
      return parseAmountToCents(value);
    } catch (e) {
      ctx.addIssue({ code: "custom", message: `${campo}: ${errorMessage(e)}` });
      return z.NEVER;
    }
  });

export const tipoDeCambio = z.string({ error: "Escriba el tipo de cambio." }).transform((value, ctx) => {
  try {
    const rateE4 = parseRate(value);
    const error = validateExchangeRate(rateE4);
    if (error) throw new Error(error);
    return rateE4;
  } catch (e) {
    ctx.addIssue({ code: "custom", message: errorMessage(e) });
    return z.NEVER;
  }
});

export const fechaOperacion = z.string({ error: "Elija la fecha." }).transform((value, ctx) => {
  try {
    return operationDate(value);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: errorMessage(e) });
    return z.NEVER;
  }
});

export const fechaDia = z.string().transform((value, ctx) => {
  try {
    return parseDateInput(value);
  } catch (e) {
    ctx.addIssue({ code: "custom", message: errorMessage(e) });
    return z.NEVER;
  }
});

export const obligatorio = (campo: string, max = 120) =>
  z.string({ error: `${campo} es obligatorio.` }).trim().min(1, `${campo} es obligatorio.`).max(max, `${campo} es demasiado largo.`);

export const opcional = (max = 300) =>
  z
    .string()
    .trim()
    .max(max, "Texto demasiado largo.")
    .optional()
    .transform((v) => (v ? v : null));

/** Entero opcional escrito como texto ("" → null). */
export const enteroOpcional = (campo: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: `${campo}: escriba un número entero entre ${min} y ${max}.` });
        return z.NEVER;
      }
      return n;
    });

export const cantidad = z.coerce
  .number({ error: "Escriba la cantidad." })
  .int("La cantidad debe ser un número entero.")
  .positive("La cantidad debe ser mayor a 0.")
  .max(100_000, "Cantidad demasiado grande.");

export const moneda = z.enum(["BOB", "USD"], { error: "Elija la moneda." });

export const FUEL = ["GASOLINA", "DIESEL", "GNV", "OTRO"] as const;
export const CONDITION = ["NUEVO", "USADO", "REACONDICIONADO"] as const;
export const PAYMENT = ["EFECTIVO", "TRANSFERENCIA", "QR", "TARJETA", "OTRO"] as const;
export const EXTRA_TYPES = ["FLETE", "ADUANA", "TRANSPORTE", "OTRO"] as const;

/** Fecha de vencimiento (puede ser futura); "" → null. Se guarda al mediodía de La Paz. */
export const fechaVencimiento = z
  .string()
  .optional()
  .transform((value, ctx) => {
    if (!value) return null;
    try {
      return new Date(`${parseDateInput(value)}T12:00:00-04:00`);
    } catch (e) {
      ctx.addIssue({ code: "custom", message: errorMessage(e) });
      return z.NEVER;
    }
  });

/** Monto opcional ("" → null). */
export const montoOpcional = (campo: string) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value?.trim()) return null;
      try {
        return parseAmountToCents(value);
      } catch (e) {
        ctx.addIssue({ code: "custom", message: `${campo}: ${errorMessage(e)}` });
        return z.NEVER;
      }
    });

/** Condición de pago de una compra o venta. */
export const condicion = {
  condicion: z.enum(["CONTADO", "CREDITO"], { error: "Elija si es de contado o a crédito." }),
  vence: fechaVencimiento,
  anticipo: montoOpcional("El anticipo"),
};

/** Un pago (cobro de venta o pago de compra), en cualquier moneda con su TC. */
export const pagoSchema = z.object({
  fecha: fechaOperacion,
  moneda,
  tc: tipoDeCambio,
  monto: monto("El monto del pago"),
  metodo: z.enum(PAYMENT, { error: "Elija la forma de pago." }),
  notas: opcional(300),
});
