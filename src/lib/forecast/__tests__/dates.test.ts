import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  compareDates,
  dayOfWeek,
  daysBetween,
  daysInMonth,
  isLeapYear,
  isValidDate,
  isWeekend,
  parseDate,
} from "../dates";
import { ForecastError } from "../errors";

describe("parseDate", () => {
  it("accepts real dates including 29 Feb in a leap year", () => {
    expect(parseDate("2024-02-29")).toEqual({ year: 2024, month: 2, day: 29 });
  });

  it.each(["2025-02-29", "2025-13-01", "2025-00-10", "2025-04-31", "2025-1-01", "20250101", "", "2025-01-01T00:00"])(
    "rejects %s",
    (bad) => {
      expect(() => parseDate(bad)).toThrow(ForecastError);
      expect(isValidDate(bad)).toBe(false);
    },
  );
});

describe("leap years", () => {
  it("follows the Gregorian rule", () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(2100)).toBe(false);
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2025-01-31", 1)).toBe("2025-02-01");
    expect(addDays("2025-12-31", 1)).toBe("2026-01-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });

  it("handles leap days", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2024-02-28", 2)).toBe("2024-03-01");
    expect(addDays("2023-02-28", 1)).toBe("2023-03-01");
    expect(addDays("2024-03-01", -366)).toBe("2023-03-01");
  });

  it("adds long spans exactly", () => {
    expect(addDays("2000-01-01", 365 * 400 + 97)).toBe("2400-01-01");
    expect(addDays("1970-01-01", 0)).toBe("1970-01-01");
  });

  it("rejects fractional day counts", () => {
    expect(() => addDays("2025-01-01", 1.5)).toThrow(ForecastError);
  });
});

describe("addMonths", () => {
  it("clamps 31 Jan to the end of February and recovers on 31 Mar", () => {
    expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2025-01-31", 2)).toBe("2025-03-31");
  });

  it("clamps 30 day months", () => {
    expect(addMonths("2025-03-31", 1)).toBe("2025-04-30");
    expect(addMonths("2025-01-30", 1)).toBe("2025-02-28");
  });

  it("moves across years in both directions", () => {
    expect(addMonths("2025-11-15", 3)).toBe("2026-02-15");
    expect(addMonths("2025-01-15", -2)).toBe("2024-11-15");
    expect(addMonths("2025-01-15", 12)).toBe("2026-01-15");
    expect(addMonths("2025-01-15", -13)).toBe("2023-12-15");
  });

  it("clamps 29 Feb to 28 Feb in a common year", () => {
    expect(addMonths("2024-02-29", 12)).toBe("2025-02-28");
    expect(addMonths("2024-02-29", 48)).toBe("2028-02-29");
  });
});

describe("dayOfWeek", () => {
  it("matches known dates (0 is Sunday)", () => {
    expect(dayOfWeek("1970-01-01")).toBe(4);
    expect(dayOfWeek("2025-01-01")).toBe(3);
    expect(dayOfWeek("2024-02-29")).toBe(4);
    expect(dayOfWeek("2025-06-07")).toBe(6);
    expect(dayOfWeek("2025-06-08")).toBe(0);
    expect(dayOfWeek("1969-12-31")).toBe(3);
  });

  it("flags weekends", () => {
    expect(isWeekend("2025-06-07")).toBe(true);
    expect(isWeekend("2025-06-08")).toBe(true);
    expect(isWeekend("2025-06-09")).toBe(false);
  });
});

describe("compareDates and daysBetween", () => {
  it("orders dates", () => {
    expect(compareDates("2025-01-01", "2025-01-02")).toBeLessThan(0);
    expect(compareDates("2025-01-02", "2025-01-01")).toBeGreaterThan(0);
    expect(compareDates("2025-01-01", "2025-01-01")).toBe(0);
  });

  it("counts days across a leap day and year end", () => {
    expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
    expect(daysBetween("2025-12-31", "2026-01-01")).toBe(1);
    expect(daysBetween("2025-01-10", "2025-01-01")).toBe(-9);
  });
});
