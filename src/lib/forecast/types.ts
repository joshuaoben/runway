/** A calendar date as `YYYY-MM-DD`. No time zone is attached to it. */
export type CalDate = string;

/** ISO 4217 currency code, upper case. */
export type CurrencyCode = string;

/** Currencies the engine knows the minor-unit exponent of. */
export const SUPPORTED_CURRENCIES = ["CAD", "USD", "GBP", "EUR", "NGN", "JPY"] as const;

/** An amount in integer minor units (cents, kobo, pence) of one currency. */
export interface Money {
  amount: number;
  currency: CurrencyCode;
}

/** A user-entered exchange rate: one unit of `from` is worth `rate` units of `to`. */
export interface ExchangeRate {
  from: CurrencyCode;
  to: CurrencyCode;
  rate: number;
  asOf: CalDate;
}

export type Cadence = "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";

export type InvoiceStatus =
  | { kind: "draft" }
  | { kind: "sent" }
  | { kind: "paid"; paidDate: CalDate };

/** Money a client owes, due `termsDays` after the issue date unless overridden. */
export interface Invoice {
  id: string;
  /** Who is expected to pay. */
  client: string;
  /** Positive amount in minor units. */
  amount: number;
  currency: CurrencyCode;
  issueDate: CalDate;
  termsDays: number;
  /** When the client is actually expected to pay, replacing issue date plus terms. */
  expectedPaidDate?: CalDate;
  status: InvoiceStatus;
}

interface RecurringBase {
  id: string;
  label: string;
  /** Positive amount in minor units; the item's kind sets the sign. */
  amount: number;
  currency: CurrencyCode;
  cadence: Cadence;
  /** First occurrence. Monthly, quarterly and yearly schedules clamp to month end. */
  anchorDate: CalDate;
  /** Last date an occurrence may fall on, inclusive. */
  endDate?: CalDate;
}

export type RecurringIncome = RecurringBase;
export type RecurringExpense = RecurringBase;

/** A single dated movement of money. Positive is income, negative is spending. */
export interface OneOff {
  id: string;
  label: string;
  /** Signed amount in minor units. */
  amount: number;
  currency: CurrencyCode;
  date: CalDate;
}

export interface Plan {
  baseCurrency: CurrencyCode;
  /** Balances held per currency, as they stood at the end of `balancesAsOf`. */
  startingBalances: Money[];
  balancesAsOf: CalDate;
  /** Lowest acceptable balance, in base currency minor units. */
  floor: number;
  exchangeRates: ExchangeRate[];
  invoices: Invoice[];
  recurringIncome: RecurringIncome[];
  recurringExpenses: RecurringExpense[];
  oneOffs: OneOff[];
}

/** One change a scenario makes on top of a plan. */
export type Overlay =
  /** Moves an invoice's expected payment date by `days` (negative moves it earlier). */
  | { type: "delayInvoice"; invoiceId: string; days: number }
  /** Removes an invoice's receipt from the forecast, as if the client never pays. */
  | { type: "markUnpaid"; invoiceId: string }
  /** Replaces an item's amount (all occurrences of a recurring item). */
  | { type: "changeAmount"; itemId: string; amount: number }
  /** Drops the occurrence of a recurring item or one-off scheduled on `date`. */
  | { type: "skipOccurrence"; itemId: string; date: CalDate }
  /** Adds a one-off that is not in the plan. */
  | { type: "addOneOff"; oneOff: OneOff };

export interface Scenario {
  name: string;
  overlays: Overlay[];
}

export interface ForecastOptions {
  /** Moves income landing on a Saturday or Sunday to the next Monday. */
  shiftWeekendPayments?: boolean;
  /** Counts draft invoices as expected income. Off by default. */
  includeDrafts?: boolean;
}

export type EntryKind = "invoice" | "income" | "expense" | "oneOff";

export interface LedgerEntry {
  itemId: string;
  label: string;
  kind: EntryKind;
  /** Signed amount in base currency minor units. */
  amount: number;
  /** The date the schedule gave before delays or weekend shifts. */
  scheduledDate: CalDate;
}

export interface LedgerDay {
  date: CalDate;
  entries: LedgerEntry[];
  /** Closing balance in base currency minor units. */
  closingBalance: number;
}

export interface ForecastResult {
  baseCurrency: CurrencyCode;
  from: CalDate;
  /** Last ledger date, inclusive. */
  to: CalDate;
  horizonDays: number;
  floor: number;
  /** Starting balances plus every counted entry dated before `from`. */
  openingBalance: number;
  ledger: LedgerDay[];
  /** Earliest ledger date whose closing balance is below the floor, or null. */
  firstDayBelowFloor: CalDate | null;
  /** Lowest closing balance and the earliest date it occurs on. */
  lowest: { date: CalDate; balance: number };
  /** Days from `from` to the first day below floor; null when it never happens in the horizon. */
  runwayDays: number | null;
}
