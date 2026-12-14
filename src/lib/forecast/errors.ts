export type ForecastErrorCode =
  | "invalid-date"
  | "invalid-amount"
  | "invalid-rate"
  | "invalid-cadence"
  | "invalid-horizon"
  | "unknown-currency"
  | "duplicate-id"
  | "unknown-item"
  | "invalid-scenario"
  | "from-before-balance-date";

/** Raised for malformed input. `code` is stable; `message` is for people. */
export class ForecastError extends Error {
  readonly code: ForecastErrorCode;

  constructor(code: ForecastErrorCode, message: string) {
    super(message);
    this.name = "ForecastError";
    this.code = code;
  }
}

/** Raised when a conversion needs a rate the plan does not hold. */
export class MissingRateError extends Error {
  readonly from: string;
  readonly to: string;

  constructor(from: string, to: string) {
    super(`No exchange rate available to convert ${from} to ${to}`);
    this.name = "MissingRateError";
    this.from = from;
    this.to = to;
  }
}
