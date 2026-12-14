import {
  addDays,
  daysBetween,
  forecast,
  ForecastError,
  MissingRateError,
  type CalDate,
  type ForecastResult,
  type Invoice,
  type Plan,
  type Scenario,
} from "@/lib/forecast";
import { formatDay, formatMoney, plural } from "@/lib/format";
import type { Settings } from "@/lib/store";

export type Analysis = { ok: true; result: ForecastResult } | { ok: false; message: string };

/** The first day the forecast can start on: today, but never before the balance date. */
export function forecastStart(plan: Plan, today: CalDate): CalDate {
  return plan.balancesAsOf > today ? plan.balancesAsOf : today;
}

/** Runs the engine and turns its refusals into a message a person can act on. */
export function analyse(plan: Plan, scenario: Scenario | null, today: CalDate, settings: Settings): Analysis {
  try {
    const result = forecast(plan, scenario, forecastStart(plan, today), settings.horizonDays, {
      shiftWeekendPayments: settings.shiftWeekendPayments,
      includeDrafts: settings.includeDrafts,
    });
    return { ok: true, result };
  } catch (error) {
    if (error instanceof ForecastError || error instanceof MissingRateError) return { ok: false, message: error.message };
    throw error;
  }
}

export interface Headline {
  tone: "good" | "bad";
  /** The sentence answering the one question. */
  text: string;
  /** The same answer as a day count or date, for comparison lines. */
  short: string;
}

export function headline(result: ForecastResult): Headline {
  if (result.firstDayBelowFloor === null) {
    return {
      tone: "good",
      text: `Your balance stays above your floor for ${plural(result.horizonDays, "day")}`,
      short: `Above the floor for ${plural(result.horizonDays, "day")}`,
    };
  }
  const date = formatDay(result.firstDayBelowFloor);
  return {
    tone: "bad",
    text: `Drops below your floor on ${date}`,
    short: `Below the floor on ${date}`,
  };
}

/** One sentence on the lowest point of the forecast. */
export function lowestLine(result: ForecastResult): string {
  return `Lowest balance ${formatMoney(result.lowest.balance, result.baseCurrency)} on ${formatDay(result.lowest.date)}`;
}

/** How a scenario's shortfall date compares with the base plan's. */
export function compareLine(base: ForecastResult, other: ForecastResult): string {
  const a = base.firstDayBelowFloor;
  const b = other.firstDayBelowFloor;
  if (a === null && b === null) return "Neither plan drops below the floor in this period.";
  if (a === null && b !== null) return `This scenario drops below the floor on ${formatDay(b)}; the base plan does not.`;
  if (a !== null && b === null) return `This scenario never drops below the floor in this period; the base plan does on ${formatDay(a)}.`;
  const days = daysBetween(a as CalDate, b as CalDate);
  if (days === 0) return "The shortfall date does not change.";
  return `The shortfall moves ${plural(Math.abs(days), "day")} ${days < 0 ? "earlier" : "later"}, from ${formatDay(a as CalDate)} to ${formatDay(b as CalDate)}.`;
}

/** When an invoice is expected to be paid: the override, or issue date plus terms. */
export function expectedPaidDate(invoice: Invoice): CalDate {
  if (invoice.status.kind === "paid") return invoice.status.paidDate;
  return invoice.expectedPaidDate ?? addDays(invoice.issueDate, invoice.termsDays);
}
