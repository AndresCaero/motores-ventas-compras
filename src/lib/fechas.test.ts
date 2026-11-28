import { describe, expect, it } from "vitest";
import {
  dayRange,
  formatDateBo,
  lastMonths,
  monthBounds,
  monthKey,
  operationDate,
  parseDateInput,
  shiftMonth,
  todayLaPaz,
} from "./fechas";

describe("fechas en hora de Bolivia (UTC−4)", () => {
  it("el día de hoy depende de La Paz, no de UTC", () => {
    // 2026-11-29 02:00 UTC = 2026-11-28 22:00 en La Paz
    expect(todayLaPaz(new Date("2026-11-29T02:00:00Z"))).toBe("2026-11-28");
    expect(todayLaPaz(new Date("2026-11-29T05:00:00Z"))).toBe("2026-11-29");
  });

  it("valida fechas escritas aaaa-mm-dd", () => {
    expect(parseDateInput("2026-11-03")).toBe("2026-11-03");
    expect(() => parseDateInput("2026-02-30")).toThrow();
    expect(() => parseDateInput("03/11/2026")).toThrow();
    expect(() => parseDateInput("")).toThrow();
  });

  it("un rango de días va de la medianoche de La Paz a la medianoche del día siguiente", () => {
    const r = dayRange("2026-11-01", "2026-11-30");
    expect(r.gte.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(r.lt.toISOString()).toBe("2026-12-01T04:00:00.000Z");
  });

  it("rechaza rangos al revés", () => {
    expect(() => dayRange("2026-11-30", "2026-11-01")).toThrow(/anterior/);
  });

  it("límites de un mes", () => {
    expect(monthBounds("2026-11")).toEqual({ desde: "2026-11-01", hasta: "2026-11-30" });
    expect(monthBounds("2028-02")).toEqual({ desde: "2028-02-01", hasta: "2028-02-29" });
    expect(() => monthBounds("2026-13")).toThrow();
  });

  it("mes de una fecha en La Paz y meses vecinos", () => {
    expect(monthKey(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-11", 2)).toBe("2027-01");
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("formato boliviano", () => {
    expect(formatDateBo(new Date("2026-11-03T18:00:00Z"))).toBe("03/11/2026");
    expect(formatDateBo(new Date("2026-11-04T02:00:00Z"))).toBe("03/11/2026");
  });

  it("fecha de una operación: hoy conserva la hora; otro día queda al mediodía", () => {
    const now = new Date("2026-11-28T15:30:00Z");
    expect(operationDate("2026-11-28", now)).toEqual(now);
    expect(operationDate("2026-11-20", now).toISOString()).toBe("2026-11-20T16:00:00.000Z");
  });

  it("no acepta operaciones con fecha futura", () => {
    expect(() => operationDate("2026-11-29", new Date("2026-11-28T15:30:00Z"))).toThrow(/futura/);
  });
});
