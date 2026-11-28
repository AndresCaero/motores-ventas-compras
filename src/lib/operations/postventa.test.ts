import { describe, expect, it } from "vitest";
import { addDaysToDay, buildQuote, quoteValidity, warrantyStatus, whatsappLink } from "./postventa";
import { OperationError } from "./rules";

describe("sumar días a una fecha de La Paz", () => {
  it("cruza meses y años", () => {
    expect(addDaysToDay("2026-11-28", 90)).toBe("2027-02-26");
    expect(addDaysToDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysToDay("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDaysToDay("2026-11-28", 0)).toBe("2026-11-28");
  });
});

describe("garantía de un motor", () => {
  const venta = new Date("2026-11-28T19:00:00Z"); // 28/11 en La Paz

  it("vence N días después de la venta y está vigente hasta ese día inclusive", () => {
    expect(warrantyStatus(venta, 90, "2026-11-28")).toEqual({ vence: "2027-02-26", vigente: true, diasRestantes: 90 });
    expect(warrantyStatus(venta, 90, "2027-02-26")).toEqual({ vence: "2027-02-26", vigente: true, diasRestantes: 0 });
  });

  it("vencida al día siguiente", () => {
    expect(warrantyStatus(venta, 90, "2027-02-27")).toEqual({ vence: "2027-02-26", vigente: false, diasRestantes: 0 });
  });

  it("sin días no hay garantía", () => {
    expect(warrantyStatus(venta, null, "2026-11-28")).toBeNull();
    expect(warrantyStatus(venta, 0, "2026-11-28")).toBeNull();
  });

  it("usa el día de La Paz, no el de UTC", () => {
    // 1 de diciembre 02:00 UTC = 30 de noviembre en La Paz
    expect(warrantyStatus(new Date("2026-12-01T02:00:00Z"), 1, "2026-11-30")?.vence).toBe("2026-12-01");
  });
});

describe("vigencia de una cotización", () => {
  it("vigente hasta su fecha inclusive", () => {
    const hasta = new Date("2026-12-05T16:00:00Z");
    expect(quoteValidity(hasta, "2026-12-05")).toBe("VIGENTE");
    expect(quoteValidity(hasta, "2026-12-06")).toBe("VENCIDA");
  });
});

describe("enlace de WhatsApp", () => {
  it("con número boliviano de 8 dígitos agrega el código 591", () => {
    expect(whatsappLink("7000-0011", "Hola")).toBe("https://wa.me/59170000011?text=Hola");
    expect(whatsappLink("+591 70000011", "a b")).toBe("https://wa.me/59170000011?text=a%20b");
  });

  it("sin número abre WhatsApp para elegir el contacto", () => {
    expect(whatsappLink(null, "Cotización P-1")).toBe("https://wa.me/?text=Cotizaci%C3%B3n%20P-1");
    expect(whatsappLink("123", "x")).toBe("https://wa.me/?text=x");
  });
});

describe("armar una cotización", () => {
  it("calcula subtotales, total y su equivalente en la otra moneda con el TC de la cotización", () => {
    const q = buildQuote({
      currency: "USD",
      rateE4: 69600,
      lines: [
        { quantity: 1, unitPriceCents: 650000, warrantyDays: 90 },
        { quantity: 2, unitPriceCents: 16000 },
      ],
    });
    expect(q.lines.map((l) => l.subtotalCents)).toEqual([650000, 32000]);
    expect(q.totalCents).toBe(682000);
    expect(q.otherCurrency).toEqual({ currency: "BOB", cents: 4746720 });
  });

  it("valida líneas, cantidades, precios y garantía", () => {
    expect(() => buildQuote({ currency: "BOB", rateE4: 69600, lines: [] })).toThrow(/al menos/);
    expect(() => buildQuote({ currency: "BOB", rateE4: 69600, lines: [{ quantity: 0, unitPriceCents: 1 }] })).toThrow(OperationError);
    expect(() => buildQuote({ currency: "BOB", rateE4: 69600, lines: [{ quantity: 1, unitPriceCents: -1 }] })).toThrow(OperationError);
    expect(() => buildQuote({ currency: "BOB", rateE4: 69600, lines: [{ quantity: 1, unitPriceCents: 1, warrantyDays: -5 }] })).toThrow(
      /garantía/,
    );
    expect(() => buildQuote({ currency: "BOB", rateE4: 0, lines: [{ quantity: 1, unitPriceCents: 1 }] })).toThrow(OperationError);
  });
});
