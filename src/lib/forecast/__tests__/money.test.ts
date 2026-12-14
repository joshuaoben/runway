import { describe, expect, it } from "vitest";
import { ForecastError, MissingRateError } from "../errors";
import { convertMinorUnits, divideHalfEven, minorUnitExponent } from "../money";
import type { ExchangeRate } from "../types";

const rate = (from: string, to: string, value: number, asOf = "2025-01-01"): ExchangeRate => ({
  from,
  to,
  rate: value,
  asOf,
});

describe("divideHalfEven", () => {
  it("rounds exact halves to the even neighbour", () => {
    expect(divideHalfEven(1n, 2n)).toBe(0n);
    expect(divideHalfEven(3n, 2n)).toBe(2n);
    expect(divideHalfEven(5n, 2n)).toBe(2n);
    expect(divideHalfEven(7n, 2n)).toBe(4n);
    expect(divideHalfEven(-1n, 2n)).toBe(0n);
    expect(divideHalfEven(-3n, 2n)).toBe(-2n);
    expect(divideHalfEven(-5n, 2n)).toBe(-2n);
  });

  it("rounds everything else to the nearest", () => {
    expect(divideHalfEven(10n, 3n)).toBe(3n);
    expect(divideHalfEven(11n, 3n)).toBe(4n);
    expect(divideHalfEven(-11n, 3n)).toBe(-4n);
  });
});

describe("convertMinorUnits", () => {
  it("returns the amount unchanged for the same currency, even with no rates", () => {
    expect(convertMinorUnits(12_345, "CAD", "CAD", [], "CAD")).toBe(12_345);
  });

  it("uses a direct rate", () => {
    expect(convertMinorUnits(100_000, "USD", "CAD", [rate("USD", "CAD", 1.35)], "CAD")).toBe(135_000);
  });

  it("uses the inverse of a rate entered the other way round", () => {
    expect(convertMinorUnits(7_400, "USD", "CAD", [rate("CAD", "USD", 0.74)], "CAD")).toBe(10_000);
  });

  it("routes two steps through the base currency and rounds once", () => {
    // EUR -> CAD at 1.5 and USD -> CAD at 0.8 (so CAD -> USD is 1.25): EUR 1.00 = USD 1.875,
    // which is 187.5 cents and rounds to the even 188.
    const rates = [rate("EUR", "CAD", 1.5), rate("USD", "CAD", 0.8)];
    expect(convertMinorUnits(100, "EUR", "USD", rates, "CAD")).toBe(188);
    // 3 EUR cents = 5.625 USD cents rounds to 6.
    expect(convertMinorUnits(3, "EUR", "USD", rates, "CAD")).toBe(6);
    // Two direct legs multiply: 1.5 * 0.8 = 1.2.
    expect(convertMinorUnits(100, "EUR", "USD", [rate("EUR", "CAD", 1.5), rate("CAD", "USD", 0.8)], "CAD")).toBe(120);
  });

  it("rounds half to even at minor-unit precision", () => {
    const half = [rate("USD", "CAD", 0.5)];
    expect(convertMinorUnits(1, "USD", "CAD", half, "CAD")).toBe(0);
    expect(convertMinorUnits(3, "USD", "CAD", half, "CAD")).toBe(2);
    expect(convertMinorUnits(5, "USD", "CAD", half, "CAD")).toBe(2);
    expect(convertMinorUnits(-5, "USD", "CAD", half, "CAD")).toBe(-2);
    expect(convertMinorUnits(-3, "USD", "CAD", half, "CAD")).toBe(-2);
  });

  it("is exact for decimal rates that floats cannot hold", () => {
    // 1.005 is not representable in binary; 100.5 cents is an exact tie and goes to the even 100.
    expect(convertMinorUnits(100, "USD", "CAD", [rate("USD", "CAD", 1.005)], "CAD")).toBe(100);
    expect(convertMinorUnits(300, "USD", "CAD", [rate("USD", "CAD", 1.005)], "CAD")).toBe(302);
  });

  it("rescales between currencies with different minor-unit exponents", () => {
    expect(convertMinorUnits(1_000, "USD", "JPY", [rate("USD", "JPY", 150)], "USD")).toBe(1_500);
    expect(convertMinorUnits(1_500, "JPY", "USD", [rate("USD", "JPY", 150)], "USD")).toBe(1_000);
  });

  it("handles rates written in exponent notation", () => {
    expect(convertMinorUnits(100_000_000, "NGN", "CAD", [rate("NGN", "CAD", 1e-7)], "CAD")).toBe(10);
  });

  it("uses the rate with the latest asOf", () => {
    const rates = [rate("USD", "CAD", 1.3, "2025-01-01"), rate("USD", "CAD", 1.4, "2025-03-01"), rate("USD", "CAD", 1.2, "2024-01-01")];
    expect(convertMinorUnits(100, "USD", "CAD", rates, "CAD")).toBe(140);
  });

  it("names the pair when no route exists", () => {
    try {
      convertMinorUnits(100, "USD", "CAD", [], "CAD");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MissingRateError);
      expect((error as MissingRateError).from).toBe("USD");
      expect((error as MissingRateError).to).toBe("CAD");
      expect((error as Error).message).toContain("USD to CAD");
    }
  });

  it("does not route through a base when only one leg exists", () => {
    expect(() => convertMinorUnits(100, "EUR", "USD", [rate("EUR", "CAD", 1.5)], "CAD")).toThrow(MissingRateError);
  });

  it("does not route when the base is one end of the pair", () => {
    expect(() => convertMinorUnits(100, "USD", "CAD", [rate("USD", "EUR", 0.9), rate("EUR", "CAD", 1.5)], "CAD")).toThrow(
      MissingRateError,
    );
  });

  it("rejects non-positive rates, fractional amounts and unknown currencies", () => {
    expect(() => convertMinorUnits(100, "USD", "CAD", [rate("USD", "CAD", 0)], "CAD")).toThrow(ForecastError);
    expect(() => convertMinorUnits(100, "USD", "CAD", [rate("USD", "CAD", -1)], "CAD")).toThrow(ForecastError);
    expect(() => convertMinorUnits(10.5, "CAD", "CAD", [], "CAD")).toThrow(ForecastError);
    expect(() => convertMinorUnits(100, "XXX", "CAD", [], "CAD")).toThrow(ForecastError);
  });
});

describe("minorUnitExponent", () => {
  it("covers the required currencies", () => {
    for (const code of ["CAD", "USD", "GBP", "EUR", "NGN"]) expect(minorUnitExponent(code)).toBe(2);
    expect(minorUnitExponent("JPY")).toBe(0);
  });
});
