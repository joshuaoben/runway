import { ForecastError, MissingRateError } from "./errors";
import type { CurrencyCode, ExchangeRate } from "./types";

/*
 * Money is an integer count of minor units. Conversion works on exact fractions
 * (BigInt) built from the decimal text of each rate, never on floating point
 * products, and rounds once at the end, half to even (banker's rounding) at the
 * minor-unit precision of the target currency: 0.5 minor units rounds to the even
 * neighbour (0.5 -> 0, 1.5 -> 2, 2.5 -> 2, -2.5 -> -2), anything else to the nearest.
 */

/** Minor-unit exponent per ISO 4217 currency: 2 means 100 minor units to one major unit. */
const EXPONENTS: Readonly<Record<string, number>> = {
  CAD: 2,
  USD: 2,
  GBP: 2,
  EUR: 2,
  NGN: 2,
  JPY: 0,
};

export function minorUnitExponent(currency: CurrencyCode): number {
  const exponent = EXPONENTS[currency];
  if (exponent === undefined) {
    throw new ForecastError("unknown-currency", `Unsupported currency code: ${String(currency)}`);
  }
  return exponent;
}

/** Throws unless `amount` is a safe integer, which is what a minor-unit amount must be. */
export function assertMinorUnits(amount: number, what: string): void {
  if (!Number.isSafeInteger(amount)) {
    throw new ForecastError("invalid-amount", `${what} must be an integer number of minor units: ${amount}`);
  }
}

interface Fraction {
  num: bigint;
  den: bigint;
}

const pow10 = (n: number): bigint => 10n ** BigInt(n);

/** Exact fraction for a positive finite decimal, read from its shortest decimal text. */
function rateToFraction(rate: number, pair: string): Fraction {
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new ForecastError("invalid-rate", `Exchange rate for ${pair} must be a positive number: ${rate}`);
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(rate.toString());
  if (!match) throw new ForecastError("invalid-rate", `Unreadable exchange rate for ${pair}: ${rate}`);
  const fraction = match[2] ?? "";
  const exp10 = Number(match[3] ?? 0) - fraction.length;
  const digits = BigInt(match[1] + fraction);
  return exp10 >= 0 ? { num: digits * pow10(exp10), den: 1n } : { num: digits, den: pow10(-exp10) };
}

/** Integer division rounding half to even. `den` must be positive. */
export function divideHalfEven(num: bigint, den: bigint): bigint {
  const negative = num < 0n;
  const abs = negative ? -num : num;
  let quotient = abs / den;
  const twiceRemainder = (abs % den) * 2n;
  if (twiceRemainder > den || (twiceRemainder === den && quotient % 2n === 1n)) quotient += 1n;
  return negative ? -quotient : quotient;
}

/** The rate for one direction of a pair: the latest `asOf`, direct preferred on a tie. */
function findFraction(rates: readonly ExchangeRate[], from: CurrencyCode, to: CurrencyCode): Fraction | null {
  let best: { rate: ExchangeRate; inverse: boolean } | null = null;
  for (const rate of rates) {
    const direct = rate.from === from && rate.to === to;
    const inverse = rate.from === to && rate.to === from;
    if (!direct && !inverse) continue;
    const isInverse = !direct;
    const better =
      best === null ||
      rate.asOf > best.rate.asOf ||
      (rate.asOf === best.rate.asOf && (isInverse === best.inverse || !isInverse));
    if (better) best = { rate, inverse: isInverse };
  }
  if (!best) return null;
  const pair = `${best.rate.from} to ${best.rate.to}`;
  const fraction = rateToFraction(best.rate.rate, pair);
  return best.inverse ? { num: fraction.den, den: fraction.num } : fraction;
}

/**
 * Converts minor units of `from` into minor units of `to`. Looks for a direct
 * rate, then the inverse of a rate entered the other way round, then a two-step
 * route through `base`. The two steps are multiplied exactly and rounded once.
 * Throws MissingRateError naming the pair when no route exists.
 */
export function convertMinorUnits(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: readonly ExchangeRate[],
  base: CurrencyCode,
): number {
  assertMinorUnits(amount, "Amount");
  const exponentFrom = minorUnitExponent(from);
  const exponentTo = minorUnitExponent(to);
  if (from === to) return amount;

  let fraction = findFraction(rates, from, to);
  if (!fraction && from !== base && to !== base) {
    const first = findFraction(rates, from, base);
    const second = findFraction(rates, base, to);
    if (first && second) fraction = { num: first.num * second.num, den: first.den * second.den };
  }
  if (!fraction) throw new MissingRateError(from, to);

  // Major-unit value times the rate, rescaled to the target's minor units.
  let num = BigInt(amount) * fraction.num;
  let den = fraction.den;
  const shift = exponentTo - exponentFrom;
  if (shift >= 0) num *= pow10(shift);
  else den *= pow10(-shift);
  return Number(divideHalfEven(num, den));
}
