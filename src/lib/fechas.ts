/**
 * Fechas en hora de Bolivia (America/La_Paz). Bolivia no tiene horario de
 * verano: siempre es UTC−4, así que se usa un desfase fijo y el resultado no
 * depende de la zona horaria del servidor (Vercel corre en UTC).
 */

const OFFSET_MS = -4 * 60 * 60 * 1000;
const OFFSET = "-04:00";
const DAY_MS = 24 * 60 * 60 * 1000;

export class DateInputError extends Error {}

/** La fecha "de pared" de La Paz como objeto con getters UTC. */
function laPazWall(date: Date): Date {
  return new Date(date.getTime() + OFFSET_MS);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026-11-28" según el reloj de La Paz. */
export function toLaPazDateString(date: Date): string {
  const w = laPazWall(date);
  return `${w.getUTCFullYear()}-${pad(w.getUTCMonth() + 1)}-${pad(w.getUTCDate())}`;
}

export function todayLaPaz(now: Date = new Date()): string {
  return toLaPazDateString(now);
}

/** Valida "aaaa-mm-dd" y que el día exista. */
export function parseDateInput(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) throw new DateInputError("Fecha inválida: use el formato aaaa-mm-dd.");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) {
    throw new DateInputError("Esa fecha no existe.");
  }
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** Medianoche de La Paz de ese día, como instante UTC. */
function startOfDay(day: string): Date {
  return new Date(`${parseDateInput(day)}T00:00:00${OFFSET}`);
}

/** Rango [desde 00:00, día siguiente a hasta 00:00) para filtrar en la base. */
export function dayRange(desde: string, hasta: string): { gte: Date; lt: Date } {
  const gte = startOfDay(desde);
  const lt = new Date(startOfDay(hasta).getTime() + DAY_MS);
  if (lt <= gte) throw new DateInputError("La fecha final no puede ser anterior a la inicial.");
  return { gte, lt };
}

/** "2026-11" → primer y último día del mes. */
export function monthBounds(month: string): { desde: string; hasta: string } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  const y = Number(m?.[1]);
  const mo = Number(m?.[2]);
  if (!m || mo < 1 || mo > 12) throw new DateInputError("Mes inválido: use aaaa-mm.");
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { desde: `${y}-${pad(mo)}-01`, hasta: `${y}-${pad(mo)}-${pad(last)}` };
}

/** Mes ("aaaa-mm") de un instante, según La Paz. */
export function monthKey(date: Date): string {
  return toLaPazDateString(date).slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  monthBounds(month); // valida
  const [y, mo] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

/** Los últimos `n` meses terminando en `month`, del más antiguo al más reciente. */
export function lastMonths(month: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => shiftMonth(month, i - (n - 1)));
}

/** 28/11/2026 */
export function formatDateBo(date: Date): string {
  const [y, m, d] = toLaPazDateString(date).split("-");
  return `${d}/${m}/${y}`;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** "2026-11" → "noviembre 2026" */
export function formatMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MESES[m - 1]} ${y}`;
}

/** "2026-11" → "nov" (para ejes de gráficos) */
export function formatMonthShort(month: string): string {
  return MESES[Number(month.slice(5, 7)) - 1].slice(0, 3);
}

/**
 * Instante que se guarda para una operación con la fecha elegida en el
 * formulario: si es hoy, la hora actual; si es otro día, el mediodía de La Paz.
 */
export function operationDate(day: string, now: Date = new Date()): Date {
  const value = parseDateInput(day);
  const today = todayLaPaz(now);
  if (value > today) throw new DateInputError("La fecha de la operación no puede ser futura.");
  if (value === today) return now;
  return new Date(`${value}T12:00:00${OFFSET}`);
}
