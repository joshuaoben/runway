import { describe, expect, it } from "vitest";
import { ForecastError } from "../errors";
import { forecast } from "../forecast";
import type { ForecastResult, Plan, Scenario } from "../types";
import { expense, income, invoice, makePlan, oneOff } from "./helpers";

function entriesOf(result: ForecastResult): string[] {
  return result.ledger.flatMap((day) => day.entries.map((e) => `${day.date}:${e.itemId}:${e.amount}`));
}

const scenario = (...overlays: Scenario["overlays"]): Scenario => ({ name: "test", overlays });

describe("delayInvoice", () => {
  it("moves the expected payment date and can push the balance under the floor", () => {
    const plan = makePlan({
      floor: 0,
      startingBalances: [{ amount: 10_000, currency: "CAD" }],
      invoices: [invoice({ amount: 100_000, termsDays: 15 })],
      recurringExpenses: [expense({ anchorDate: "2025-01-28", amount: 50_000 })],
    });
    const base = forecast(plan, null, "2025-01-01", 40);
    expect(base.firstDayBelowFloor).toBeNull();
    const delayed = forecast(plan, scenario({ type: "delayInvoice", invoiceId: "inv-1", days: 10 }), "2025-01-01", 40);
    expect(entriesOf(delayed)).toContain("2025-02-04:inv-1:100000");
    expect(delayed.firstDayBelowFloor).toBe("2025-01-28");
    expect(delayed.runwayDays).toBe(27);
  });

  it("applies on top of an expected paid date override and adds repeated delays", () => {
    const plan = makePlan({ invoices: [invoice({ expectedPaidDate: "2025-02-01" })] });
    const result = forecast(
      plan,
      scenario({ type: "delayInvoice", invoiceId: "inv-1", days: 5 }, { type: "delayInvoice", invoiceId: "inv-1", days: 2 }),
      "2025-01-01",
      60,
    );
    expect(entriesOf(result)).toEqual(["2025-02-08:inv-1:500000"]);
    expect(result.ledger.find((d) => d.date === "2025-02-08")?.entries[0].scheduledDate).toBe("2025-02-01");
  });

  it("can pull an invoice earlier with a negative delay", () => {
    const plan = makePlan({ invoices: [invoice({ termsDays: 30 })] });
    const result = forecast(plan, scenario({ type: "delayInvoice", invoiceId: "inv-1", days: -10 }), "2025-01-01", 60);
    expect(entriesOf(result)).toEqual(["2025-01-30:inv-1:500000"]);
  });

  it("shifts a delayed invoice to Monday when the weekend rule is on", () => {
    // 2025-02-09 is a Sunday; delaying 6 days lands on Saturday 2025-02-15, which moves to Monday the 17th.
    const plan = makePlan({ invoices: [invoice({ termsDays: 30 })] });
    const result = forecast(plan, scenario({ type: "delayInvoice", invoiceId: "inv-1", days: 6 }), "2025-01-01", 60, {
      shiftWeekendPayments: true,
    });
    expect(entriesOf(result)).toEqual(["2025-02-17:inv-1:500000"]);
  });

  it("can delay an invoice past the horizon", () => {
    const plan = makePlan({ invoices: [invoice({ termsDays: 15 })] });
    const result = forecast(plan, scenario({ type: "delayInvoice", invoiceId: "inv-1", days: 90 }), "2025-01-01", 60);
    expect(entriesOf(result)).toEqual([]);
  });
});

describe("markUnpaid", () => {
  it("removes the receipt entirely", () => {
    const plan = makePlan({ invoices: [invoice(), invoice({ id: "inv-2", amount: 1_000 })] });
    const result = forecast(plan, scenario({ type: "markUnpaid", invoiceId: "inv-1" }), "2025-01-01", 60);
    expect(entriesOf(result)).toEqual(["2025-02-09:inv-2:1000"]);
  });

  it("removes a receipt that is dated after the balance date", () => {
    const plan = makePlan({ invoices: [invoice({ status: { kind: "paid", paidDate: "2025-01-05" } })] });
    expect(entriesOf(forecast(plan, scenario({ type: "markUnpaid", invoiceId: "inv-1" }), "2025-01-01", 30))).toEqual([]);
  });

  it("refuses to retract money that is already in the starting balance", () => {
    const plan = makePlan({ invoices: [invoice({ status: { kind: "paid", paidDate: "2024-12-20" } })] });
    expect(() => forecast(plan, scenario({ type: "markUnpaid", invoiceId: "inv-1" }), "2025-01-01", 30)).toThrow(
      /already in the balance/,
    );
  });
});

describe("changeAmount", () => {
  it("changes every occurrence of a recurring item", () => {
    const plan = makePlan({ recurringExpenses: [expense({ anchorDate: "2025-01-05", amount: 1_000 })] });
    const result = forecast(plan, scenario({ type: "changeAmount", itemId: "exp-1", amount: 2_500 }), "2025-01-01", 70);
    expect(entriesOf(result)).toEqual(["2025-01-05:exp-1:-2500", "2025-02-05:exp-1:-2500", "2025-03-05:exp-1:-2500"]);
  });

  it("changes an invoice, converting its currency", () => {
    const plan = makePlan({
      exchangeRates: [{ from: "USD", to: "CAD", rate: 1.5, asOf: "2025-01-01" }],
      invoices: [invoice({ currency: "USD", amount: 1_000, termsDays: 5 })],
    });
    const result = forecast(plan, scenario({ type: "changeAmount", itemId: "inv-1", amount: 2_000 }), "2025-01-01", 30);
    expect(entriesOf(result)).toEqual(["2025-01-15:inv-1:3000"]);
  });

  it("keeps a one-off's sign because the new amount is signed", () => {
    const plan = makePlan({ oneOffs: [oneOff({ amount: -1_000, date: "2025-01-05" })] });
    const result = forecast(plan, scenario({ type: "changeAmount", itemId: "one-1", amount: -4_000 }), "2025-01-01", 10);
    expect(entriesOf(result)).toEqual(["2025-01-05:one-1:-4000"]);
  });

  it("lets the last overlay win", () => {
    const plan = makePlan({ recurringIncome: [income({ anchorDate: "2025-01-05", amount: 1_000 })] });
    const result = forecast(
      plan,
      scenario({ type: "changeAmount", itemId: "inc-1", amount: 2_000 }, { type: "changeAmount", itemId: "inc-1", amount: 3_000 }),
      "2025-01-01",
      10,
    );
    expect(entriesOf(result)).toEqual(["2025-01-05:inc-1:3000"]);
  });

  it("rejects negative amounts for non-one-off items and unknown ids", () => {
    const plan = makePlan({ recurringIncome: [income()] });
    expect(() => forecast(plan, scenario({ type: "changeAmount", itemId: "inc-1", amount: -1 }), "2025-01-01", 5)).toThrow(
      ForecastError,
    );
    expect(() => forecast(plan, scenario({ type: "changeAmount", itemId: "nope", amount: 1 }), "2025-01-01", 5)).toThrow(
      /No item with id nope/,
    );
  });
});

describe("skipOccurrence", () => {
  it("drops one occurrence of a recurring item and keeps the rest", () => {
    const plan = makePlan({ recurringExpenses: [expense({ anchorDate: "2025-01-31", amount: 1_000 })] });
    const result = forecast(plan, scenario({ type: "skipOccurrence", itemId: "exp-1", date: "2025-02-28" }), "2025-01-01", 90);
    expect(entriesOf(result)).toEqual(["2025-01-31:exp-1:-1000", "2025-03-31:exp-1:-1000"]);
  });

  it("matches the scheduled date even when a weekend shift moved the payment", () => {
    // 2025-06-07 is a Saturday; the occurrence is identified by that scheduled date, not Monday the 9th.
    const plan = makePlan({
      balancesAsOf: "2025-06-01",
      recurringIncome: [income({ cadence: "weekly", anchorDate: "2025-06-07", amount: 1_000 })],
    });
    const result = forecast(
      plan,
      scenario({ type: "skipOccurrence", itemId: "inc-1", date: "2025-06-07" }),
      "2025-06-01",
      20,
      { shiftWeekendPayments: true },
    );
    expect(entriesOf(result)).toEqual(["2025-06-16:inc-1:1000"]);
  });

  it("drops a one-off on its date", () => {
    const plan = makePlan({ oneOffs: [oneOff({ date: "2025-01-05" })] });
    expect(entriesOf(forecast(plan, scenario({ type: "skipOccurrence", itemId: "one-1", date: "2025-01-05" }), "2025-01-01", 10))).toEqual([]);
  });

  it("rejects dates the schedule never hits, invoices and unknown ids", () => {
    const plan = makePlan({ recurringExpenses: [expense({ anchorDate: "2025-01-31" })], invoices: [invoice()] });
    const run = (overlay: Scenario["overlays"][number]) => () => forecast(plan, scenario(overlay), "2025-01-01", 30);
    expect(run({ type: "skipOccurrence", itemId: "exp-1", date: "2025-02-27" })).toThrow(/no occurrence/);
    expect(run({ type: "skipOccurrence", itemId: "inv-1", date: "2025-02-09" })).toThrow(/mark it unpaid/);
    expect(run({ type: "skipOccurrence", itemId: "nope", date: "2025-02-09" })).toThrow(/No item with id/);
  });
});

describe("addOneOff", () => {
  it("adds money movement that the plan does not hold", () => {
    const plan = makePlan();
    const result = forecast(
      plan,
      scenario({ type: "addOneOff", oneOff: oneOff({ id: "tax", label: "Tax bill", amount: -30_000, date: "2025-01-20" }) }),
      "2025-01-01",
      30,
    );
    expect(entriesOf(result)).toEqual(["2025-01-20:tax:-30000"]);
    expect(result.lowest.balance).toBe(70_000);
  });

  it("can be changed or skipped by other overlays in the same scenario", () => {
    const added = oneOff({ id: "tax", amount: -30_000, date: "2025-01-20" });
    const plan = makePlan();
    const changed = forecast(
      plan,
      scenario({ type: "changeAmount", itemId: "tax", amount: -10_000 }, { type: "addOneOff", oneOff: added }),
      "2025-01-01",
      30,
    );
    expect(entriesOf(changed)).toEqual(["2025-01-20:tax:-10000"]);
    const skipped = forecast(
      plan,
      scenario({ type: "addOneOff", oneOff: added }, { type: "skipOccurrence", itemId: "tax", date: "2025-01-20" }),
      "2025-01-01",
      30,
    );
    expect(entriesOf(skipped)).toEqual([]);
  });

  it("rejects an id that is already in use", () => {
    const plan = makePlan({ oneOffs: [oneOff()] });
    expect(() => forecast(plan, scenario({ type: "addOneOff", oneOff: oneOff() }), "2025-01-01", 30)).toThrow(/reuses/);
  });

  it("rejects malformed added one-offs", () => {
    const run = (o: ReturnType<typeof oneOff>) => () =>
      forecast(makePlan(), scenario({ type: "addOneOff", oneOff: o }), "2025-01-01", 30);
    expect(run(oneOff({ id: "a", amount: 1.5 }))).toThrow(ForecastError);
    expect(run(oneOff({ id: "b", date: "2025-02-30" }))).toThrow(ForecastError);
    expect(run(oneOff({ id: "c", currency: "XXX" }))).toThrow(ForecastError);
  });
});

describe("scenarios leave the plan alone", () => {
  const plan = (): Plan =>
    makePlan({
      exchangeRates: [{ from: "USD", to: "CAD", rate: 1.35, asOf: "2025-01-01" }],
      invoices: [invoice(), invoice({ id: "inv-2", status: { kind: "paid", paidDate: "2025-01-04" } })],
      recurringIncome: [income({ anchorDate: "2025-01-15" })],
      recurringExpenses: [expense({ anchorDate: "2025-01-31" })],
      oneOffs: [oneOff({ date: "2025-01-12" })],
    });
  const everything = scenario(
    { type: "delayInvoice", invoiceId: "inv-1", days: 20 },
    { type: "markUnpaid", invoiceId: "inv-2" },
    { type: "changeAmount", itemId: "exp-1", amount: 1 },
    { type: "skipOccurrence", itemId: "inc-1", date: "2025-02-15" },
    { type: "addOneOff", oneOff: oneOff({ id: "extra", date: "2025-01-20" }) },
  );

  it("does not mutate the plan or the scenario", () => {
    const p = plan();
    const before = structuredClone(p);
    const s = structuredClone(everything);
    forecast(p, s, "2025-01-01", 90, { shiftWeekendPayments: true, includeDrafts: true });
    expect(p).toEqual(before);
    expect(s).toEqual(everything);
  });

  it("gives the same baseline before and after a scenario run", () => {
    const p = plan();
    const first = forecast(p, null, "2025-01-01", 90);
    const withScenario = forecast(p, everything, "2025-01-01", 90);
    const second = forecast(p, null, "2025-01-01", 90);
    expect(second).toEqual(first);
    expect(withScenario).not.toEqual(first);
  });

  it("treats an empty scenario like no scenario", () => {
    const p = plan();
    expect(forecast(p, { name: "empty", overlays: [] }, "2025-01-01", 90)).toEqual(forecast(p, null, "2025-01-01", 90));
  });
});
