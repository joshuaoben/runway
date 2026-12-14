import { describe, expect, it } from "vitest";
import { ForecastError, MissingRateError } from "../errors";
import { forecast } from "../forecast";
import type { ForecastResult } from "../types";
import { expense, income, invoice, makePlan, oneOff } from "./helpers";

/** Dates that carry entries, as `date:itemId:amount`. */
function entriesOf(result: ForecastResult): string[] {
  return result.ledger.flatMap((day) => day.entries.map((e) => `${day.date}:${e.itemId}:${e.amount}`));
}

describe("invoice terms", () => {
  it("lands an invoice at issue date plus net terms", () => {
    for (const [terms, date] of [
      [15, "2025-01-25"],
      [30, "2025-02-09"],
      [60, "2025-03-11"],
    ] as const) {
      const plan = makePlan({ invoices: [invoice({ termsDays: terms })] });
      expect(entriesOf(forecast(plan, null, "2025-01-01", 90))).toEqual([`${date}:inv-1:500000`]);
    }
  });

  it("uses the expected paid date override instead of the terms", () => {
    const plan = makePlan({ invoices: [invoice({ expectedPaidDate: "2025-04-01" })] });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 120))).toEqual(["2025-04-01:inv-1:500000"]);
  });

  it("rolls net terms across a leap day", () => {
    const plan = makePlan({
      balancesAsOf: "2024-02-01",
      invoices: [invoice({ issueDate: "2024-02-01", termsDays: 30 })],
    });
    expect(entriesOf(forecast(plan, null, "2024-02-01", 60))).toEqual(["2024-03-02:inv-1:500000"]);
  });

  it("leaves paid invoices out of the future", () => {
    const plan = makePlan({ invoices: [invoice({ status: { kind: "paid", paidDate: "2024-12-20" } })] });
    const result = forecast(plan, null, "2025-01-01", 90);
    expect(entriesOf(result)).toEqual([]);
    expect(result.openingBalance).toBe(100_000);
  });

  it("counts a receipt dated after the balance date, which the starting balance lacks", () => {
    const plan = makePlan({ invoices: [invoice({ status: { kind: "paid", paidDate: "2025-01-05" } })] });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 30))).toEqual(["2025-01-05:inv-1:500000"]);
  });

  it("leaves drafts out unless asked", () => {
    const plan = makePlan({ invoices: [invoice({ status: { kind: "draft" } })] });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 90))).toEqual([]);
    expect(entriesOf(forecast(plan, null, "2025-01-01", 90, { includeDrafts: true }))).toEqual([
      "2025-02-09:inv-1:500000",
    ]);
  });

  it("brings an overdue unpaid invoice in the day after the balance date", () => {
    const plan = makePlan({ invoices: [invoice({ issueDate: "2024-11-01", termsDays: 30 })] });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 10))).toEqual(["2025-01-02:inv-1:500000"]);
  });
});

describe("recurring items", () => {
  it("clamps a 31 Jan monthly item to 28 Feb and back to 31 Mar", () => {
    const plan = makePlan({ recurringExpenses: [expense({ anchorDate: "2025-01-31", amount: 10_000 })] });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 90))).toEqual([
      "2025-01-31:exp-1:-10000",
      "2025-02-28:exp-1:-10000",
      "2025-03-31:exp-1:-10000",
    ]);
  });

  it("clamps to 29 Feb in a leap year", () => {
    const plan = makePlan({
      balancesAsOf: "2024-01-01",
      recurringExpenses: [expense({ anchorDate: "2024-01-31", amount: 10_000 })],
    });
    expect(entriesOf(forecast(plan, null, "2024-01-01", 91))).toEqual([
      "2024-01-31:exp-1:-10000",
      "2024-02-29:exp-1:-10000",
      "2024-03-31:exp-1:-10000",
    ]);
  });

  it("keeps biweekly spacing across year end", () => {
    const plan = makePlan({
      balancesAsOf: "2025-12-01",
      recurringIncome: [income({ cadence: "biweekly", anchorDate: "2025-12-12", amount: 1_000 })],
    });
    expect(entriesOf(forecast(plan, null, "2025-12-01", 60))).toEqual([
      "2025-12-12:inc-1:1000",
      "2025-12-26:inc-1:1000",
      "2026-01-09:inc-1:1000",
      "2026-01-23:inc-1:1000",
    ]);
  });

  it("includes an occurrence on the end date and none after it", () => {
    const withEnd = (endDate: string) =>
      makePlan({ recurringIncome: [income({ anchorDate: "2025-01-15", endDate, amount: 1_000 })] });
    expect(entriesOf(forecast(withEnd("2025-03-15"), null, "2025-01-01", 180))).toHaveLength(3);
    expect(entriesOf(forecast(withEnd("2025-03-14"), null, "2025-01-01", 180))).toHaveLength(2);
  });

  it("starts at the anchor and ignores occurrences up to the balance date", () => {
    const plan = makePlan({ recurringExpenses: [expense({ anchorDate: "2024-10-01", amount: 1_000 })] });
    // 2025-01-01 is the balance date, so that day's rent is already in the balance.
    expect(entriesOf(forecast(plan, null, "2025-01-01", 40))).toEqual(["2025-02-01:exp-1:-1000"]);
  });
});

describe("weekend shift", () => {
  // 2025-06-07 is a Saturday, 2025-06-08 a Sunday, 2025-06-09 a Monday.
  const base = { balancesAsOf: "2025-06-01" };

  it("moves Saturday and Sunday income to Monday only when asked", () => {
    const plan = makePlan({
      ...base,
      oneOffs: [
        oneOff({ id: "sat", amount: 100, date: "2025-06-07" }),
        oneOff({ id: "sun", amount: 200, date: "2025-06-08" }),
        oneOff({ id: "fri", amount: 300, date: "2025-06-06" }),
      ],
    });
    expect(entriesOf(forecast(plan, null, "2025-06-01", 14))).toEqual([
      "2025-06-06:fri:300",
      "2025-06-07:sat:100",
      "2025-06-08:sun:200",
    ]);
    expect(entriesOf(forecast(plan, null, "2025-06-01", 14, { shiftWeekendPayments: true }))).toEqual([
      "2025-06-06:fri:300",
      "2025-06-09:sat:100",
      "2025-06-09:sun:200",
    ]);
  });

  it("shifts invoices and recurring income but never expenses", () => {
    const plan = makePlan({
      ...base,
      invoices: [invoice({ issueDate: "2025-05-23", termsDays: 15 })],
      recurringIncome: [income({ cadence: "weekly", anchorDate: "2025-06-14", amount: 1_000 })],
      recurringExpenses: [expense({ cadence: "monthly", anchorDate: "2025-06-07", amount: 2_000 })],
    });
    const result = forecast(plan, null, "2025-06-01", 20, { shiftWeekendPayments: true });
    expect(entriesOf(result)).toEqual([
      "2025-06-07:exp-1:-2000",
      "2025-06-09:inv-1:500000",
      "2025-06-16:inc-1:1000",
    ]);
    expect(result.ledger.find((d) => d.date === "2025-06-09")?.entries[0].scheduledDate).toBe("2025-06-07");
  });

  it("drops income whose shifted date falls after the horizon", () => {
    const plan = makePlan({ ...base, oneOffs: [oneOff({ amount: 100, date: "2025-06-07" })] });
    expect(entriesOf(forecast(plan, null, "2025-06-01", 7, { shiftWeekendPayments: true }))).toEqual([]);
    expect(entriesOf(forecast(plan, null, "2025-06-01", 9, { shiftWeekendPayments: true }))).toEqual([
      "2025-06-09:one-1:100",
    ]);
  });

  it("pulls income scheduled before the window into it when the shift crosses the boundary", () => {
    const plan = makePlan({ ...base, oneOffs: [oneOff({ amount: 100, date: "2025-06-07" })] });
    const result = forecast(plan, null, "2025-06-09", 3, { shiftWeekendPayments: true });
    expect(entriesOf(result)).toEqual(["2025-06-09:one-1:100"]);
    expect(result.openingBalance).toBe(100_000);
  });
});

describe("multi-currency", () => {
  const usdToCad = { from: "USD", to: "CAD", rate: 1.35, asOf: "2025-01-01" };

  it("converts balances and entries to the base currency", () => {
    const plan = makePlan({
      startingBalances: [
        { amount: 100_000, currency: "CAD" },
        { amount: 10_000, currency: "USD" },
      ],
      exchangeRates: [usdToCad],
      invoices: [invoice({ amount: 20_000, currency: "USD", termsDays: 10 })],
    });
    const result = forecast(plan, null, "2025-01-01", 30);
    expect(result.openingBalance).toBe(113_500);
    expect(entriesOf(result)).toEqual(["2025-01-20:inv-1:27000"]);
    expect(result.ledger[result.ledger.length - 1].closingBalance).toBe(140_500);
  });

  it("rounds each entry half to even to base minor units", () => {
    const plan = makePlan({
      exchangeRates: [{ from: "USD", to: "CAD", rate: 0.5, asOf: "2025-01-01" }],
      oneOffs: [
        oneOff({ id: "a", amount: 5, currency: "USD", date: "2025-01-02" }),
        oneOff({ id: "b", amount: 3, currency: "USD", date: "2025-01-03" }),
        oneOff({ id: "c", amount: -5, currency: "USD", date: "2025-01-04" }),
      ],
    });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 5))).toEqual([
      "2025-01-02:a:2",
      "2025-01-03:b:2",
      "2025-01-04:c:-2",
    ]);
  });

  it("converts through the base currency when only legs to the base exist", () => {
    const plan = makePlan({
      baseCurrency: "CAD",
      exchangeRates: [usdToCad, { from: "GBP", to: "CAD", rate: 1.8, asOf: "2025-01-01" }],
      oneOffs: [oneOff({ amount: 1_000, currency: "GBP", date: "2025-01-05" })],
    });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 10))).toEqual(["2025-01-05:one-1:1800"]);
  });

  it("converts into a non-base currency's inverse and handles NGN", () => {
    const plan = makePlan({
      exchangeRates: [{ from: "CAD", to: "NGN", rate: 1100, asOf: "2025-01-01" }],
      oneOffs: [oneOff({ amount: 1_100_000, currency: "NGN", date: "2025-01-05" })],
    });
    expect(entriesOf(forecast(plan, null, "2025-01-01", 10))).toEqual(["2025-01-05:one-1:1000"]);
  });

  it("throws a typed error naming the pair when a rate is missing", () => {
    const plan = makePlan({ oneOffs: [oneOff({ amount: 100, currency: "EUR", date: "2025-01-05" })] });
    try {
      forecast(plan, null, "2025-01-01", 10);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(MissingRateError);
      expect((error as MissingRateError).from).toBe("EUR");
      expect((error as MissingRateError).to).toBe("CAD");
    }
  });

  it("throws for a starting balance with no rate instead of counting zero", () => {
    const plan = makePlan({ startingBalances: [{ amount: 500, currency: "GBP" }] });
    expect(() => forecast(plan, null, "2025-01-01", 5)).toThrow(MissingRateError);
  });
});

describe("floor and runway", () => {
  it("flags the exact day the balance drops below the floor", () => {
    const plan = makePlan({ floor: 50_000, oneOffs: [oneOff({ amount: -50_001, date: "2025-01-10" })] });
    const result = forecast(plan, null, "2025-01-01", 30);
    expect(result.firstDayBelowFloor).toBe("2025-01-10");
    expect(result.runwayDays).toBe(9);
    expect(result.lowest).toEqual({ date: "2025-01-10", balance: 49_999 });
    expect(result.ledger[8].closingBalance).toBe(100_000);
  });

  it("does not flag a balance that equals the floor", () => {
    const plan = makePlan({ floor: 50_000, oneOffs: [oneOff({ amount: -50_000, date: "2025-01-10" })] });
    const result = forecast(plan, null, "2025-01-01", 30);
    expect(result.firstDayBelowFloor).toBeNull();
    expect(result.runwayDays).toBeNull();
    expect(result.lowest).toEqual({ date: "2025-01-10", balance: 50_000 });
  });

  it("reports zero runway when the first day is already below the floor", () => {
    const plan = makePlan({ floor: 200_000 });
    const result = forecast(plan, null, "2025-01-01", 5);
    expect(result.firstDayBelowFloor).toBe("2025-01-01");
    expect(result.runwayDays).toBe(0);
  });

  it("keeps the first breach and the earliest lowest date when the balance recovers", () => {
    const plan = makePlan({
      floor: 0,
      oneOffs: [
        oneOff({ id: "a", amount: -150_000, date: "2025-01-03" }),
        oneOff({ id: "b", amount: 100_000, date: "2025-01-06" }),
        oneOff({ id: "c", amount: -100_000, date: "2025-01-08" }),
      ],
    });
    const result = forecast(plan, null, "2025-01-01", 10);
    expect(result.firstDayBelowFloor).toBe("2025-01-03");
    expect(result.runwayDays).toBe(2);
    expect(result.lowest).toEqual({ date: "2025-01-03", balance: -50_000 });
  });

  it("nets entries on the same day before judging the floor", () => {
    const plan = makePlan({
      floor: 0,
      oneOffs: [
        oneOff({ id: "out", amount: -150_000, date: "2025-01-03" }),
        oneOff({ id: "in", amount: 60_000, date: "2025-01-03" }),
      ],
    });
    const result = forecast(plan, null, "2025-01-01", 5);
    expect(result.ledger[2].closingBalance).toBe(10_000);
    expect(result.firstDayBelowFloor).toBeNull();
  });
});

describe("horizon", () => {
  it("covers horizonDays days from the start date", () => {
    const result = forecast(makePlan(), null, "2025-01-01", 10);
    expect(result.ledger).toHaveLength(10);
    expect(result.ledger[0].date).toBe("2025-01-01");
    expect(result.ledger[9].date).toBe("2025-01-10");
    expect(result.to).toBe("2025-01-10");
  });

  it("counts an entry on the last horizon day and not the day after", () => {
    const plan = makePlan({
      oneOffs: [
        oneOff({ id: "last", amount: -1_000, date: "2025-01-10" }),
        oneOff({ id: "after", amount: -5_000, date: "2025-01-11" }),
      ],
    });
    const result = forecast(plan, null, "2025-01-01", 10);
    expect(entriesOf(result)).toEqual(["2025-01-10:last:-1000"]);
    expect(result.ledger[9].closingBalance).toBe(99_000);
  });

  it("folds entries before the start date into the opening balance", () => {
    const plan = makePlan({ oneOffs: [oneOff({ amount: -1_000, date: "2025-01-03" })] });
    const result = forecast(plan, null, "2025-01-05", 3);
    expect(result.openingBalance).toBe(99_000);
    expect(result.ledger[0].closingBalance).toBe(99_000);
    expect(entriesOf(result)).toEqual([]);
  });

  it("ignores entries dated on or before the balance date", () => {
    const plan = makePlan({ oneOffs: [oneOff({ amount: -1_000, date: "2025-01-01" })] });
    expect(forecast(plan, null, "2025-01-01", 3).openingBalance).toBe(100_000);
  });

  it("supports a one day horizon", () => {
    const plan = makePlan({ oneOffs: [oneOff({ amount: -1_000, date: "2025-01-02" })] });
    const result = forecast(plan, null, "2025-01-02", 1);
    expect(result.ledger).toHaveLength(1);
    expect(result.ledger[0].closingBalance).toBe(99_000);
  });
});

describe("input checks", () => {
  it("rejects a bad horizon", () => {
    for (const horizon of [0, -1, 1.5, Number.NaN]) {
      expect(() => forecast(makePlan(), null, "2025-01-01", horizon)).toThrow(ForecastError);
    }
  });

  it("rejects a start date before the balance date", () => {
    expect(() => forecast(makePlan(), null, "2024-12-31", 5)).toThrow(/before the balance date/);
  });

  it("rejects invalid dates, float amounts, unknown currencies and duplicate ids", () => {
    const run = (plan: ReturnType<typeof makePlan>) => () => forecast(plan, null, "2025-01-01", 5);
    expect(() => forecast(makePlan(), null, "2025-02-30", 5)).toThrow(ForecastError);
    expect(run(makePlan({ oneOffs: [oneOff({ date: "2025-13-01" })] }))).toThrow(ForecastError);
    expect(run(makePlan({ oneOffs: [oneOff({ amount: 10.5 })] }))).toThrow(ForecastError);
    expect(run(makePlan({ oneOffs: [oneOff({ currency: "XXX" })] }))).toThrow(ForecastError);
    expect(run(makePlan({ oneOffs: [oneOff({ id: "x" }), oneOff({ id: "x" })] }))).toThrow(/more than once/);
    expect(run(makePlan({ invoices: [invoice({ amount: -5 })] }))).toThrow(ForecastError);
  });
});
