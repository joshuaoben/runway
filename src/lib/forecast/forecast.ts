import { addDays, compareDates, dayOfWeek, daysBetween, isWeekend, parseDate } from "./dates";
import { ForecastError } from "./errors";
import { convertMinorUnits } from "./money";
import { scheduledDates } from "./recurrence";
import { resolveScenario, type ResolvedScenario } from "./scenario";
import type {
  CalDate,
  EntryKind,
  ForecastOptions,
  ForecastResult,
  LedgerDay,
  LedgerEntry,
  Plan,
  Scenario,
} from "./types";
import { validatePlan } from "./validate";

interface Event extends LedgerEntry {
  /** The date the money actually moves. */
  date: CalDate;
}

/** The Monday on or after `date`. */
function nextMonday(date: CalDate): CalDate {
  const dow = dayOfWeek(date);
  return dow === 6 ? addDays(date, 2) : dow === 0 ? addDays(date, 1) : date;
}

/**
 * Builds every cash movement of the plan that falls after the balance date and
 * on or before `to`, with delays, weekend shifts and scenario overlays applied.
 * Nothing in `plan` or `scenario` is modified.
 */
function buildEvents(plan: Plan, resolved: ResolvedScenario, to: CalDate, options: ForecastOptions): Event[] {
  const asOf = plan.balancesAsOf;
  const events: Event[] = [];

  const toBase = (amount: number, currency: string): number =>
    convertMinorUnits(amount, currency, plan.baseCurrency, plan.exchangeRates, plan.baseCurrency);

  const push = (
    itemId: string,
    label: string,
    kind: EntryKind,
    amount: number,
    currency: string,
    scheduledDate: CalDate,
    plannedDate: CalDate,
  ): void => {
    const base = toBase(amount, currency);
    let date = plannedDate;
    if (options.shiftWeekendPayments && base > 0 && isWeekend(date)) date = nextMonday(date);
    if (compareDates(date, asOf) <= 0 || compareDates(date, to) > 0) return;
    events.push({ itemId, label, kind, amount: base, scheduledDate, date });
  };

  for (const invoice of plan.invoices) {
    if (resolved.unpaidInvoices.has(invoice.id)) continue;
    const amount = resolved.amounts.get(invoice.id) ?? invoice.amount;
    if (invoice.status.kind === "paid") {
      // A receipt dated after the balance snapshot is not in the starting balance yet.
      push(invoice.id, invoice.client, "invoice", amount, invoice.currency, invoice.status.paidDate, invoice.status.paidDate);
      continue;
    }
    if (invoice.status.kind === "draft" && !options.includeDrafts) continue;
    const expected = invoice.expectedPaidDate ?? addDays(invoice.issueDate, invoice.termsDays);
    let planned = addDays(expected, resolved.invoiceDelays.get(invoice.id) ?? 0);
    // An unpaid invoice already past due is assumed to arrive the day after the balance date.
    if (compareDates(planned, asOf) <= 0) planned = addDays(asOf, 1);
    push(invoice.id, invoice.client, "invoice", amount, invoice.currency, expected, planned);
  }

  const recurring = [
    ...plan.recurringIncome.map((item) => ({ item, kind: "income" as const, sign: 1 })),
    ...plan.recurringExpenses.map((item) => ({ item, kind: "expense" as const, sign: -1 })),
  ];
  for (const { item, kind, sign } of recurring) {
    const amount = resolved.amounts.get(item.id) ?? item.amount;
    const skipped = resolved.skips.get(item.id);
    // Occurrences run from the anchor so a weekend shift can pull one from before the window into it.
    for (const date of scheduledDates(item, to)) {
      if (skipped?.has(date)) continue;
      push(item.id, item.label, kind, sign * amount, item.currency, date, date);
    }
  }

  for (const oneOff of [...plan.oneOffs, ...resolved.extraOneOffs]) {
    if (resolved.skips.get(oneOff.id)?.has(oneOff.date)) continue;
    const amount = resolved.amounts.get(oneOff.id) ?? oneOff.amount;
    push(oneOff.id, oneOff.label, "oneOff", amount, oneOff.currency, oneOff.date, oneOff.date);
  }

  return events;
}

/**
 * Day-by-day cash forecast in the plan's base currency.
 *
 * The ledger covers `horizonDays` days starting on `from` (so the last day is
 * `from + horizonDays - 1`, and an entry on that day counts while one the day
 * after does not). The starting balances are the balance at the end of
 * `plan.balancesAsOf`; anything dated on or before that day is assumed to be in
 * them already. `from` must not be earlier than that date. Each entry is
 * converted to base currency and rounded on its own, and the starting balances
 * are converted the same way, so every figure is an exact integer sum.
 */
export function forecast(
  plan: Plan,
  scenario: Scenario | null,
  from: CalDate,
  horizonDays: number,
  options: ForecastOptions = {},
): ForecastResult {
  parseDate(from);
  if (!Number.isInteger(horizonDays) || horizonDays < 1) {
    throw new ForecastError("invalid-horizon", `Horizon must be a whole number of days, at least 1: ${horizonDays}`);
  }
  validatePlan(plan);
  if (compareDates(from, plan.balancesAsOf) < 0) {
    throw new ForecastError(
      "from-before-balance-date",
      `Forecast start ${from} is before the balance date ${plan.balancesAsOf}`,
    );
  }

  const resolved = resolveScenario(plan, scenario);
  const to = addDays(from, horizonDays - 1);
  const events = buildEvents(plan, resolved, to, options);

  let openingBalance = plan.startingBalances.reduce(
    (sum, balance) =>
      sum + convertMinorUnits(balance.amount, balance.currency, plan.baseCurrency, plan.exchangeRates, plan.baseCurrency),
    0,
  );
  const byDate = new Map<CalDate, LedgerEntry[]>();
  for (const { date, ...entry } of events) {
    if (compareDates(date, from) < 0) {
      openingBalance += entry.amount;
    } else {
      const day = byDate.get(date) ?? [];
      day.push(entry);
      byDate.set(date, day);
    }
  }

  const ledger: LedgerDay[] = [];
  let balance = openingBalance;
  let firstDayBelowFloor: CalDate | null = null;
  let lowest = { date: from, balance: Infinity };
  for (let i = 0; i < horizonDays; i++) {
    const date = addDays(from, i);
    const entries = byDate.get(date) ?? [];
    balance += entries.reduce((sum, entry) => sum + entry.amount, 0);
    ledger.push({ date, entries, closingBalance: balance });
    if (balance < plan.floor && firstDayBelowFloor === null) firstDayBelowFloor = date;
    if (balance < lowest.balance) lowest = { date, balance };
  }

  return {
    baseCurrency: plan.baseCurrency,
    from,
    to,
    horizonDays,
    floor: plan.floor,
    openingBalance,
    ledger,
    firstDayBelowFloor,
    lowest,
    runwayDays: firstDayBelowFloor === null ? null : daysBetween(from, firstDayBelowFloor),
  };
}
