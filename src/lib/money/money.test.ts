import { describe, expect, it } from "vitest";
import {
  convertCents,
  divRoundHalfEven,
  formatMoney,
  formatRate,
  lineSubtotalCents,
  marginBoth,
  MoneyError,
  parseAmountToCents,
  parseRate,
  rateToDecimalString,
  sumCents,
  toBothCurrencies,
  validateExchangeRate,
} from "./money";

describe("redondeo bancario", () => {
  it("redondea al par cuando queda exactamente a la mitad", () => {
    expect(divRoundHalfEven(5n, 10n)).toBe(0n); // 0,5 → 0
    expect(divRoundHalfEven(15n, 10n)).toBe(2n); // 1,5 → 2
    expect(divRoundHalfEven(25n, 10n)).toBe(2n); // 2,5 → 2
    expect(divRoundHalfEven(35n, 10n)).toBe(4n); // 3,5 → 4
  });

  it("redondea normal cuando no está a la mitad", () => {
    expect(divRoundHalfEven(14n, 10n)).toBe(1n);
    expect(divRoundHalfEven(16n, 10n)).toBe(2n);
    expect(divRoundHalfEven(20n, 10n)).toBe(2n);
  });

  it("es simétrico con negativos", () => {
    expect(divRoundHalfEven(-5n, 10n)).toBe(0n);
    expect(divRoundHalfEven(-15n, 10n)).toBe(-2n);
    expect(divRoundHalfEven(-25n, 10n)).toBe(-2n);
    expect(divRoundHalfEven(-16n, 10n)).toBe(-2n);
    expect(divRoundHalfEven(15n, -10n)).toBe(-2n);
  });

  it("no permite dividir entre cero", () => {
    expect(() => divRoundHalfEven(1n, 0n)).toThrow(MoneyError);
  });
});

describe("tipo de cambio", () => {
  it("lo convierte a entero en diezmilésimas sin usar decimales flotantes", () => {
    expect(parseRate("6.96")).toBe(69600);
    expect(parseRate("6.9612")).toBe(69612);
    expect(parseRate("10")).toBe(100000);
    expect(parseRate("6,97")).toBe(69700); // coma decimal como se escribe en Bolivia
    expect(parseRate(6.97)).toBe(69700);
    expect(parseRate(" 7.0 ")).toBe(70000);
  });

  it("acepta el Decimal de Prisma (cualquier objeto con toString)", () => {
    expect(parseRate({ toString: () => "6.9600" })).toBe(69600);
  });

  it("rechaza valores inválidos", () => {
    for (const v of ["", "abc", "-6.96", "6.96123", "0", "1e3", "6.9.6", Number.NaN]) {
      expect(() => parseRate(v), String(v)).toThrow(MoneyError);
    }
  });

  it("valida un rango razonable de Bs por 1 USD", () => {
    expect(validateExchangeRate(69600)).toBeNull();
    expect(validateExchangeRate(10000)).toBeNull(); // 1,0000
    expect(validateExchangeRate(1000000)).toBeNull(); // 100,0000
    expect(validateExchangeRate(5000)).toMatch(/entre/);
    expect(validateExchangeRate(1500000)).toMatch(/entre/);
    expect(validateExchangeRate(0)).toMatch(/entre/);
    expect(validateExchangeRate(6.96)).toMatch(/entero/);
  });

  it("se muestra con 4 decimales y coma", () => {
    expect(formatRate(69600)).toBe("6,9600");
    expect(formatRate(105000)).toBe("10,5000");
  });

  it("se guarda como texto decimal para el Decimal(10,4) de la base, ida y vuelta exacta", () => {
    expect(rateToDecimalString(69600)).toBe("6.9600");
    expect(rateToDecimalString(70512)).toBe("7.0512");
    expect(parseRate(rateToDecimalString(69612))).toBe(69612);
    expect(() => rateToDecimalString(6.96)).toThrow(MoneyError);
    expect(() => rateToDecimalString(0)).toThrow(MoneyError);
  });
});

describe("conversión Bs / USD", () => {
  const TC = 69600; // 6,96 Bs por 1 USD

  it("USD → Bs multiplica por el tipo de cambio", () => {
    expect(convertCents(10000, "USD", "BOB", TC)).toBe(69600); // 100,00 USD = 696,00 Bs
    expect(convertCents(1, "USD", "BOB", TC)).toBe(7); // 0,0696 Bs → 0,07
  });

  it("Bs → USD divide entre el tipo de cambio, con redondeo bancario", () => {
    expect(convertCents(10000, "BOB", "USD", TC)).toBe(1437); // 14,3678… USD → 14,37
    expect(convertCents(69600, "BOB", "USD", TC)).toBe(10000);
  });

  it("aplica redondeo bancario cuando el resultado cae justo en medio centavo", () => {
    // A 6,9500 Bs por USD:
    expect(convertCents(50, "USD", "BOB", 69500)).toBe(348); // 3,475 Bs → 3,48 (par)
    expect(convertCents(10, "USD", "BOB", 69500)).toBe(70); // 0,695 Bs → 0,70 (par)
    expect(convertCents(30, "USD", "BOB", 69500)).toBe(208); // 2,085 Bs → 2,08 (par)
  });

  it("misma moneda devuelve el mismo monto", () => {
    expect(convertCents(12345, "BOB", "BOB", TC)).toBe(12345);
    expect(convertCents(12345, "USD", "USD", TC)).toBe(12345);
  });

  it("rechaza montos que no son enteros o tipos de cambio inválidos", () => {
    expect(() => convertCents(10.5, "USD", "BOB", TC)).toThrow(MoneyError);
    expect(() => convertCents(100, "USD", "BOB", 0)).toThrow(MoneyError);
    expect(() => convertCents(100, "USD", "BOB", 6.96)).toThrow(MoneyError);
  });

  it("maneja montos grandes sin perder precisión", () => {
    // 2.000.000,00 USD a 6,9612 = 13.922.400,00 Bs
    expect(convertCents(200_000_000, "USD", "BOB", 69612)).toBe(1_392_240_000);
  });

  it("devuelve el monto en ambas monedas", () => {
    expect(toBothCurrencies({ cents: 100000, currency: "USD" }, TC)).toEqual({ usdCents: 100000, bobCents: 696000 });
    expect(toBothCurrencies({ cents: 696000, currency: "BOB" }, TC)).toEqual({ usdCents: 100000, bobCents: 696000 });
  });
});

describe("margen en ambas monedas", () => {
  it("convierte venta y costo cada uno con su propio tipo de cambio", () => {
    // Compra 6.000 USD a 6,96; venta 9.000 USD a 7,00.
    const m = marginBoth(
      { cents: 900000, currency: "USD", rateE4: 70000 },
      { cents: 600000, currency: "USD", rateE4: 69600 },
    );
    expect(m.usdCents).toBe(300000); // 3.000 USD
    expect(m.bobCents).toBe(6300000 - 4176000); // 63.000 − 41.760 = 21.240 Bs (incluye diferencia cambiaria)
  });

  it("funciona con compra en USD y venta en Bs", () => {
    // Compra 5.000 USD a 6,96 = 34.800 Bs; venta 45.000 Bs a 9,00 = 5.000 USD.
    const m = marginBoth(
      { cents: 4500000, currency: "BOB", rateE4: 90000 },
      { cents: 500000, currency: "USD", rateE4: 69600 },
    );
    expect(m.bobCents).toBe(4500000 - 3480000);
    expect(m.usdCents).toBe(0);
  });

  it("puede ser negativo (pérdida)", () => {
    const m = marginBoth({ cents: 100, currency: "BOB", rateE4: 69600 }, { cents: 200, currency: "BOB", rateE4: 69600 });
    expect(m.bobCents).toBe(-100);
  });
});

describe("montos de líneas", () => {
  it("multiplica cantidad por precio unitario", () => {
    expect(lineSubtotalCents(3, 12550)).toBe(37650);
    expect(lineSubtotalCents(1, 0)).toBe(0);
  });

  it("rechaza cantidades no enteras o no positivas y precios negativos", () => {
    expect(() => lineSubtotalCents(0, 100)).toThrow(MoneyError);
    expect(() => lineSubtotalCents(1.5, 100)).toThrow(MoneyError);
    expect(() => lineSubtotalCents(2, -1)).toThrow(MoneyError);
  });

  it("rechaza resultados fuera del rango seguro", () => {
    expect(() => lineSubtotalCents(2, Number.MAX_SAFE_INTEGER)).toThrow(MoneyError);
  });

  it("suma montos en centavos", () => {
    expect(sumCents([100, 250, 5])).toBe(355);
    expect(sumCents([])).toBe(0);
    expect(() => sumCents([1, 0.5])).toThrow(MoneyError);
  });
});

describe("lectura de montos escritos", () => {
  it("acepta coma o punto como separador decimal", () => {
    expect(parseAmountToCents("1234,56")).toBe(123456);
    expect(parseAmountToCents("1234.56")).toBe(123456);
    expect(parseAmountToCents("1234.5")).toBe(123450);
    expect(parseAmountToCents("12")).toBe(1200);
    expect(parseAmountToCents(" 0,07 ")).toBe(7);
  });

  it("rechaza formatos ambiguos o inválidos", () => {
    for (const v of ["", "abc", "1,234.56", "1.234,56", "12,345", "-5", "1e3", "12.", ".5"]) {
      expect(() => parseAmountToCents(v), v).toThrow(MoneyError);
    }
  });
});

describe("formato de montos", () => {
  it("muestra bolivianos y dólares al estilo boliviano", () => {
    expect(formatMoney(123456, "BOB")).toBe("Bs 1.234,56");
    expect(formatMoney(123456, "USD")).toBe("$us 1.234,56");
    expect(formatMoney(7, "BOB")).toBe("Bs 0,07");
    expect(formatMoney(1_392_240_000, "BOB")).toBe("Bs 13.922.400,00");
  });

  it("muestra el signo en negativos", () => {
    expect(formatMoney(-150, "USD")).toBe("-$us 1,50");
  });
});
