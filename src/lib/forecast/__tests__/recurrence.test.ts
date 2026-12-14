import { describe, expect, it } from "vitest";
import { isScheduledOn, scheduledDates } from "../recurrence";

describe("scheduledDates", () => {
  it("clamps a 31st monthly schedule to month end and recovers on the 31st", () => {
    expect(scheduledDates({ cadence: "monthly", anchorDate: "2025-01-31" }, "2025-05-31")).toEqual([
      "2025-01-31",
      "2025-02-28",
      "2025-03-31",
      "2025-04-30",
      "2025-05-31",
    ]);
  });

  it("uses 29 Feb in a leap year", () => {
    expect(scheduledDates({ cadence: "monthly", anchorDate: "2024-01-31" }, "2024-03-31")).toEqual([
      "2024-01-31",
      "2024-02-29",
      "2024-03-31",
    ]);
    expect(scheduledDates({ cadence: "monthly", anchorDate: "2024-01-29" }, "2024-03-29")).toEqual([
      "2024-01-29",
      "2024-02-29",
      "2024-03-29",
    ]);
    expect(scheduledDates({ cadence: "monthly", anchorDate: "2025-01-29" }, "2025-03-29")).toEqual([
      "2025-01-29",
      "2025-02-28",
      "2025-03-29",
    ]);
  });

  it("moves a 29 Feb yearly schedule to 28 Feb in common years and back in leap years", () => {
    expect(scheduledDates({ cadence: "yearly", anchorDate: "2024-02-29" }, "2028-12-31")).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
  });

  it("steps weekly and biweekly, across year end", () => {
    expect(scheduledDates({ cadence: "weekly", anchorDate: "2025-12-19" }, "2026-01-09")).toEqual([
      "2025-12-19",
      "2025-12-26",
      "2026-01-02",
      "2026-01-09",
    ]);
    expect(scheduledDates({ cadence: "biweekly", anchorDate: "2025-12-12" }, "2026-01-30")).toEqual([
      "2025-12-12",
      "2025-12-26",
      "2026-01-09",
      "2026-01-23",
    ]);
  });

  it("steps quarterly", () => {
    expect(scheduledDates({ cadence: "quarterly", anchorDate: "2025-11-30" }, "2026-11-30")).toEqual([
      "2025-11-30",
      "2026-02-28",
      "2026-05-30",
      "2026-08-30",
      "2026-11-30",
    ]);
  });

  it("includes the end date and stops after it", () => {
    const base = { cadence: "monthly", anchorDate: "2025-01-15" } as const;
    expect(scheduledDates({ ...base, endDate: "2025-03-15" }, "2025-12-31")).toHaveLength(3);
    expect(scheduledDates({ ...base, endDate: "2025-03-14" }, "2025-12-31")).toHaveLength(2);
  });

  it("returns nothing when the anchor is after the limit", () => {
    expect(scheduledDates({ cadence: "weekly", anchorDate: "2026-01-01" }, "2025-12-31")).toEqual([]);
  });
});

describe("isScheduledOn", () => {
  it("matches occurrences only", () => {
    const schedule = { cadence: "monthly", anchorDate: "2025-01-31" } as const;
    expect(isScheduledOn(schedule, "2025-02-28")).toBe(true);
    expect(isScheduledOn(schedule, "2025-02-27")).toBe(false);
    expect(isScheduledOn({ ...schedule, endDate: "2025-02-01" }, "2025-02-28")).toBe(false);
  });
});
