/**
 * Postventa y cotizaciones (puro): garantía por motor y armado de cotizaciones.
 * Fechas en días de La Paz (ver `src/lib/fechas.ts`).
 */
import { parseDateInput, toLaPazDateString } from "@/lib/fechas";
import { convertCents, lineSubtotalCents, MoneyError, sumCents, validateExchangeRate, type Currency } from "@/lib/money/money";
import { OperationError } from "./rules";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "2026-11-28" + 90 → "2027-02-26" (días de calendario). */
export function addDaysToDay(day: string, days: number): string {
  const [y, m, d] = parseDateInput(day).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY_MS);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / DAY_MS);
}

export type WarrantyStatus = { vence: string; vigente: boolean; diasRestantes: number };

/** Garantía desde el día de la venta (La Paz). Vigente hasta el día de vencimiento inclusive. */
export function warrantyStatus(saleDate: Date, days: number | null | undefined, today: string): WarrantyStatus | null {
  if (!days || days <= 0) return null;
  const vence = addDaysToDay(toLaPazDateString(saleDate), days);
  const restantes = daysBetween(today, vence);
  return { vence, vigente: restantes >= 0, diasRestantes: Math.max(restantes, 0) };
}

/** Una cotización vale hasta su fecha inclusive. */
export function quoteValidity(validUntil: Date, today: string): "VIGENTE" | "VENCIDA" {
  return toLaPazDateString(validUntil) >= today ? "VIGENTE" : "VENCIDA";
}

export type QuoteLineInput = { quantity: number; unitPriceCents: number; warrantyDays?: number | null };

export function buildQuote<L extends QuoteLineInput>(input: { currency: Currency; rateE4: number; lines: L[] }) {
  const rateError = validateExchangeRate(input.rateE4);
  if (rateError) throw new OperationError(rateError);
  if (input.lines.length === 0) throw new OperationError("La cotización debe tener al menos una línea.");

  const lines = input.lines.map((l) => {
    if (l.warrantyDays != null && (!Number.isSafeInteger(l.warrantyDays) || l.warrantyDays < 0 || l.warrantyDays > 3650)) {
      throw new OperationError("La garantía debe ser un número de días entre 0 y 3650.");
    }
    try {
      return { ...l, subtotalCents: lineSubtotalCents(l.quantity, l.unitPriceCents) };
    } catch (e) {
      if (e instanceof MoneyError) throw new OperationError(e.message);
      throw e;
    }
  });
  const totalCents = sumCents(lines.map((l) => l.subtotalCents));
  const other: Currency = input.currency === "USD" ? "BOB" : "USD";
  return { lines, totalCents, otherCurrency: { currency: other, cents: convertCents(totalCents, input.currency, other, input.rateE4) } };
}

/**
 * Enlace para compartir por WhatsApp. Con un celular boliviano (8 dígitos) o un
 * número con código de país abre ese chat; si no, WhatsApp pide elegir contacto.
 */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  let digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 8) digits = `591${digits}`;
  const to = digits.length >= 10 ? digits : "";
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}
