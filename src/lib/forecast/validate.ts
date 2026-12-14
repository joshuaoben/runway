import { parseDate } from "./dates";
import { ForecastError } from "./errors";
import { assertMinorUnits, minorUnitExponent } from "./money";
import type { Plan, RecurringIncome } from "./types";

const CADENCES = new Set(["weekly", "biweekly", "monthly", "quarterly", "yearly"]);

function checkAmount(amount: number, what: string, allowNegative: boolean): void {
  assertMinorUnits(amount, what);
  if (!allowNegative && amount < 0) {
    throw new ForecastError("invalid-amount", `${what} must not be negative: ${amount}`);
  }
}

/** Throws a ForecastError for the first malformed field in the plan. */
export function validatePlan(plan: Plan): void {
  minorUnitExponent(plan.baseCurrency);
  parseDate(plan.balancesAsOf);
  checkAmount(plan.floor, "Floor", true);
  for (const balance of plan.startingBalances) {
    minorUnitExponent(balance.currency);
    checkAmount(balance.amount, `Starting balance in ${balance.currency}`, true);
  }
  for (const rate of plan.exchangeRates) {
    minorUnitExponent(rate.from);
    minorUnitExponent(rate.to);
    parseDate(rate.asOf);
  }

  const ids = new Set<string>();
  const claim = (id: string): void => {
    if (ids.has(id)) throw new ForecastError("duplicate-id", `Item id is used more than once: ${id}`);
    ids.add(id);
  };

  for (const invoice of plan.invoices) {
    claim(invoice.id);
    minorUnitExponent(invoice.currency);
    checkAmount(invoice.amount, `Invoice ${invoice.id} amount`, false);
    parseDate(invoice.issueDate);
    if (!Number.isInteger(invoice.termsDays) || invoice.termsDays < 0) {
      throw new ForecastError("invalid-amount", `Invoice ${invoice.id} terms must be a whole number of days`);
    }
    if (invoice.expectedPaidDate !== undefined) parseDate(invoice.expectedPaidDate);
    if (invoice.status.kind === "paid") parseDate(invoice.status.paidDate);
  }

  const recurring: RecurringIncome[] = [...plan.recurringIncome, ...plan.recurringExpenses];
  for (const item of recurring) {
    claim(item.id);
    minorUnitExponent(item.currency);
    checkAmount(item.amount, `Item ${item.id} amount`, false);
    parseDate(item.anchorDate);
    if (item.endDate !== undefined) parseDate(item.endDate);
    if (!CADENCES.has(item.cadence)) {
      throw new ForecastError("invalid-cadence", `Item ${item.id} has an unknown cadence: ${String(item.cadence)}`);
    }
  }

  for (const oneOff of plan.oneOffs) {
    claim(oneOff.id);
    minorUnitExponent(oneOff.currency);
    checkAmount(oneOff.amount, `One-off ${oneOff.id} amount`, true);
    parseDate(oneOff.date);
  }
}

