import { addDays, type CalDate, type Plan } from "@/lib/forecast";
import { DEFAULT_SETTINGS, type AppData } from "./schema";

/** A new id for a plan item, e.g. `inv-k3f9a2`. */
export function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

/** An empty plan in Canadian dollars with a zero balance and a zero floor. */
export function emptyData(today: CalDate): AppData {
  const plan: Plan = {
    baseCurrency: "CAD",
    startingBalances: [{ amount: 0, currency: "CAD" }],
    balancesAsOf: today,
    floor: 0,
    exchangeRates: [],
    invoices: [],
    recurringIncome: [],
    recurringExpenses: [],
    oneOffs: [],
  };
  return { plan, scenarios: [], settings: { ...DEFAULT_SETTINGS } };
}

/** A fictional plan dated from `today`: two invoices, a retainer, rent, bills and one purchase. */
export function sampleData(today: CalDate): AppData {
  const plan: Plan = {
    baseCurrency: "CAD",
    startingBalances: [{ amount: 420_000, currency: "CAD" }],
    balancesAsOf: today,
    floor: 150_000,
    exchangeRates: [],
    invoices: [
      { id: "sample-inv-a", client: "Client A", amount: 380_000, currency: "CAD", issueDate: addDays(today, -20), termsDays: 30, status: { kind: "sent" } },
      { id: "sample-inv-b", client: "Client B", amount: 520_000, currency: "CAD", issueDate: addDays(today, -6), termsDays: 60, status: { kind: "sent" } },
    ],
    recurringIncome: [
      { id: "sample-inc-retainer", label: "Client C retainer", amount: 150_000, currency: "CAD", cadence: "monthly", anchorDate: addDays(today, 18) },
    ],
    recurringExpenses: [
      { id: "sample-exp-rent", label: "Rent", amount: 240_000, currency: "CAD", cadence: "monthly", anchorDate: addDays(today, 3) },
      { id: "sample-exp-software", label: "Software", amount: 14_000, currency: "CAD", cadence: "monthly", anchorDate: addDays(today, 7) },
      { id: "sample-exp-insurance", label: "Insurance", amount: 48_000, currency: "CAD", cadence: "quarterly", anchorDate: addDays(today, 35) },
    ],
    oneOffs: [{ id: "sample-one-laptop", label: "Laptop", amount: -190_000, currency: "CAD", date: addDays(today, 24) }],
  };
  return {
    plan,
    scenarios: [{ name: "Client B pays 30 days late", overlays: [{ type: "delayInvoice", invoiceId: "sample-inv-b", days: 30 }] }],
    settings: { ...DEFAULT_SETTINGS },
  };
}
