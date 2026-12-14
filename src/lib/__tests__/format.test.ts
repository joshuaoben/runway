import { describe, expect, it } from "vitest";
import { formatDay, formatMoney, minorToText, sanitizeAmountText, textToMinor, todayLocal } from "@/lib/format";

describe("amount text", () => {
  it("formats minor units as text and back", () => {
    expect(minorToText(123456, "CAD")).toBe("1234.56");
    expect(minorToText(-5, "CAD")).toBe("-0.05");
    expect(minorToText(1200, "JPY")).toBe("1200");
    expect(textToMinor("1234.56", "CAD")).toBe(123456);
    expect(textToMinor("12.5", "CAD")).toBe(1250);
    expect(textToMinor("-0.05", "CAD")).toBe(-5);
    expect(textToMinor("", "CAD")).toBeNull();
    expect(textToMinor("-", "CAD")).toBeNull();
  });

  it("prevents characters that can never be valid", () => {
    expect(sanitizeAmountText("12a3", "CAD", false)).toBe("123");
    expect(sanitizeAmountText("-12", "CAD", false)).toBe("12");
    expect(sanitizeAmountText("-12", "CAD", true)).toBe("-12");
    expect(sanitizeAmountText("1.234", "CAD", false)).toBe("1.23");
    expect(sanitizeAmountText("1,5", "CAD", false)).toBe("1.5");
    expect(sanitizeAmountText("1.5", "JPY", false)).toBe("1");
  });
});

describe("display", () => {
  it("formats money and calendar dates without a time zone shift", () => {
    expect(formatMoney(123456, "USD")).toBe("$1,234.56");
    expect(formatDay("2026-03-01")).toBe("Sun, Mar 1, 2026");
    expect(formatDay("2026-03-01", { weekday: false, year: false })).toBe("Mar 1");
  });

  it("reads the local calendar date", () => {
    expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
