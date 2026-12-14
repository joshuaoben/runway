import { minorUnitExponent, parseDate, type CalDate, type CurrencyCode } from "@/lib/forecast";

const LOCALE = "en";

/** Formats minor units as a currency amount, e.g. 123456 CAD as "CA$1,234.56". */
export function formatMoney(minor: number, currency: CurrencyCode): string {
  const exponent = minorUnitExponent(currency);
  return new Intl.NumberFormat(LOCALE, {
    style: "currency",
    currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(minor / 10 ** exponent);
}

/** A calendar date as "Mon, Feb 3, 2025". The date has no time zone, so none is applied. */
export function formatDay(date: CalDate, options: { weekday?: boolean; year?: boolean } = {}): string {
  const { year, month, day } = parseDate(date);
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: "UTC",
    weekday: options.weekday === false ? undefined : "short",
    month: "short",
    day: "numeric",
    year: options.year === false ? undefined : "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** Plain decimal text for editing: 123456 CAD as "1234.56". */
export function minorToText(minor: number, currency: CurrencyCode): string {
  const exponent = minorUnitExponent(currency);
  const negative = minor < 0;
  const digits = String(Math.abs(minor)).padStart(exponent + 1, "0");
  const whole = digits.slice(0, digits.length - exponent);
  const fraction = exponent > 0 ? digits.slice(-exponent) : "";
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** Removes characters that can never be part of an amount and caps the decimals. */
export function sanitizeAmountText(text: string, currency: CurrencyCode, allowNegative: boolean): string {
  const exponent = minorUnitExponent(currency);
  let out = text.replace(/,/g, ".").replace(allowNegative ? /[^0-9.-]/g : /[^0-9.]/g, "");
  const negative = allowNegative && out.startsWith("-");
  out = out.replace(/-/g, "");
  const dot = out.indexOf(".");
  if (dot >= 0) {
    out = exponent === 0 ? out.slice(0, dot) : out.slice(0, dot + 1) + out.slice(dot + 1).replace(/\./g, "").slice(0, exponent);
  }
  return (negative ? "-" : "") + out;
}

/** Parses sanitised amount text into minor units, or null when it is empty or incomplete. */
export function textToMinor(text: string, currency: CurrencyCode): number | null {
  const exponent = minorUnitExponent(currency);
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) return null;
  const fraction = (match[3] ?? "").padEnd(exponent, "0");
  const minor = Number(match[2] + fraction);
  if (!Number.isSafeInteger(minor)) return null;
  return match[1] ? -minor : minor;
}

/** Whole days as text: 1 as "1 day", 30 as "30 days". */
export function plural(count: number, noun: string): string {
  return `${count} ${noun}${Math.abs(count) === 1 ? "" : "s"}`;
}

/** Local calendar date of the device as YYYY-MM-DD. */
export function todayLocal(now: Date = new Date()): CalDate {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A short amount for chart axes: 1250000 CAD as "CA$12K". */
export function formatCompact(minor: number, currency: CurrencyCode): string {
  const exponent = minorUnitExponent(currency);
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(minor / 10 ** exponent);
}
