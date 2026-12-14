import { ForecastError } from "./errors";
import type { CalDate } from "./types";

/*
 * Calendar date helpers. Dates are `YYYY-MM-DD` strings and all arithmetic runs on
 * a day count since 1970-01-01 (proleptic Gregorian), so no time zone or `Date`
 * object is ever involved.
 */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

interface Parts {
  year: number;
  month: number;
  day: number;
}

/** Parses a strict `YYYY-MM-DD` date and rejects impossible days such as 2025-02-29. */
export function parseDate(date: CalDate): Parts {
  const match = typeof date === "string" ? DATE_PATTERN.exec(date) : null;
  if (!match) throw new ForecastError("invalid-date", `Not a YYYY-MM-DD date: ${String(date)}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new ForecastError("invalid-date", `Not a real calendar date: ${date}`);
  }
  return { year, month, day };
}

export function isValidDate(date: CalDate): boolean {
  try {
    parseDate(date);
    return true;
  } catch {
    return false;
  }
}

export function formatDate({ year, month, day }: Parts): CalDate {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Days since 1970-01-01 for a civil date (Hinnant's days_from_civil). */
function toEpochDay({ year, month, day }: Parts): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Civil date for a day count since 1970-01-01 (Hinnant's civil_from_days). */
function fromEpochDay(epochDay: number): Parts {
  const z = epochDay + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

export function addDays(date: CalDate, days: number): CalDate {
  if (!Number.isInteger(days)) throw new ForecastError("invalid-amount", `Day count must be an integer: ${days}`);
  return formatDate(fromEpochDay(toEpochDay(parseDate(date)) + days));
}

/**
 * Adds calendar months and clamps the day to the end of the target month, so
 * 31 Jan plus one month is 28 or 29 Feb. Always add to the original anchor
 * (anchor plus n months) rather than stepping from the previous result, which
 * would drift: 31 Jan, 28 Feb, 28 Mar.
 */
export function addMonths(date: CalDate, months: number): CalDate {
  if (!Number.isInteger(months)) throw new ForecastError("invalid-amount", `Month count must be an integer: ${months}`);
  const { year, month, day } = parseDate(date);
  const index = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = index - targetYear * 12 + 1;
  return formatDate({ year: targetYear, month: targetMonth, day: Math.min(day, daysInMonth(targetYear, targetMonth)) });
}

/** Day of week, 0 for Sunday through 6 for Saturday. */
export function dayOfWeek(date: CalDate): number {
  // 1970-01-01 was a Thursday (4).
  return (((toEpochDay(parseDate(date)) + 4) % 7) + 7) % 7;
}

export function isWeekend(date: CalDate): boolean {
  const dow = dayOfWeek(date);
  return dow === 0 || dow === 6;
}

/** Negative when `a` is before `b`, zero when equal, positive when after. */
export function compareDates(a: CalDate, b: CalDate): number {
  parseDate(a);
  parseDate(b);
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Whole days from `a` to `b`; positive when `b` is later. */
export function daysBetween(a: CalDate, b: CalDate): number {
  return toEpochDay(parseDate(b)) - toEpochDay(parseDate(a));
}
