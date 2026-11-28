import { monthBounds, monthKey, parseDateInput } from "@/lib/fechas";

type SP = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Rango de fechas de los filtros (?desde=&hasta=). Si falta o es inválido,
 * usa el mes en curso (hora de Bolivia). Llamar después de leer datos de la
 * petición (searchParams o sesión): usa la fecha actual.
 */
export function rangeFromSearchParams(sp: SP, now: Date = new Date()) {
  const mesActual = monthKey(now);
  const porDefecto = monthBounds(mesActual);
  try {
    const desde = parseDateInput(first(sp.desde) ?? "");
    const hasta = parseDateInput(first(sp.hasta) ?? "");
    if (hasta < desde) return { ...porDefecto, mesActual };
    return { desde, hasta, mesActual };
  } catch {
    return { ...porDefecto, mesActual };
  }
}

/** Mes de `?mes=aaaa-mm` o el mes en curso. */
export function monthFromSearchParams(sp: SP, now: Date = new Date()) {
  const mesActual = monthKey(now);
  const mes = first(sp.mes);
  try {
    if (mes && mes <= mesActual) {
      monthBounds(mes);
      return { mes, mesActual };
    }
  } catch {
    /* mes inválido: se usa el actual */
  }
  return { mes: mesActual, mesActual };
}
