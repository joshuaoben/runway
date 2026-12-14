import type { Invoice, OneOff, Plan, RecurringExpense, RecurringIncome } from "../types";

/** An empty CAD plan with a 1,000.00 balance on 2025-01-01 and a zero floor. */
export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    baseCurrency: "CAD",
    startingBalances: [{ amount: 100_000, currency: "CAD" }],
    balancesAsOf: "2025-01-01",
    floor: 0,
    exchangeRates: [],
    invoices: [],
    recurringIncome: [],
    recurringExpenses: [],
    oneOffs: [],
    ...overrides,
  };
}

export function invoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    client: "Acme",
    amount: 500_000,
    currency: "CAD",
    issueDate: "2025-01-10",
    termsDays: 30,
    status: { kind: "sent" },
    ...overrides,
  };
}

export function income(overrides: Partial<RecurringIncome> = {}): RecurringIncome {
  return {
    id: "inc-1",
    label: "Retainer",
    amount: 200_000,
    currency: "CAD",
    cadence: "monthly",
    anchorDate: "2025-01-15",
    ...overrides,
  };
}

export function expense(overrides: Partial<RecurringExpense> = {}): RecurringExpense {
  return {
    id: "exp-1",
    label: "Rent",
    amount: 150_000,
    currency: "CAD",
    cadence: "monthly",
    anchorDate: "2025-01-01",
    ...overrides,
  };
}

export function oneOff(overrides: Partial<OneOff> = {}): OneOff {
  return { id: "one-1", label: "Laptop", amount: -50_000, currency: "CAD", date: "2025-01-10", ...overrides };
}
