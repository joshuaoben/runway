# Runway

Runway is a cash-flow planner for independent contractors and freelancers whose income arrives on payment terms (net 15, net 30, net 60) while rent and bills arrive on fixed dates.

Released under the [MIT License](LICENSE).

## Who it is for

One person planning their own money on their own device. The plan stays in the browser: there are no accounts, no server and no network calls for data.

## Questions it answers

- On which day does my balance first go below my floor?
- How many days of runway do I have from today?
- What is the lowest my balance gets, and when?
- What changes if a client pays late, never pays, or a bill changes?

## Current state

The forecast engine (`src/lib/forecast/`), local persistence (`src/lib/store/`), the design system and component library (`src/ui/`) and three screens: Overview (the headline answer and a daily balance chart), Plan (invoices, recurring income, bills, one-offs, balances and rates) and Scenarios (changes compared side by side with the base plan). A first-run screen offers a fictional sample plan, an empty start or an import.

## Where things live

- `src/ui/`: `tokens.css` (colour, space, radius, type, motion; light and dark) and the component library. Screens compose these parts only; a test fails on raw colours, single-edge accent borders and hand-made controls outside the library.
- `src/lib/store/`: the versioned JSON document, validation, migration and the IndexedDB record. Every change is written as it happens; there is no save button.
- `src/features/`: the screens (`overview`, `plan`, `scenarios`), `first-run` and the `shell`.

## Saved data

The plan and scenarios live in IndexedDB on the device. Export file downloads one JSON document (`app`, `version`, `plan`, `scenarios`, `settings`); Import file validates it field by field, refuses a bad file with the reason and changes nothing, and otherwise replaces the plan (with undo). Older files are upgraded by the migration steps in `src/lib/store/schema.ts`; a file from a newer version is refused.

## Run and test

```
npm install
npm test            # Vitest unit tests
npm run lint        # ESLint
npx tsc --noEmit    # type check, strict mode
npm run dev         # the app at http://localhost:3000
npm run build       # production build
```

## Using the engine

```ts
import { forecast } from "@/lib/forecast";

const result = forecast(plan, scenario /* or null */, "2025-01-01", 90, { shiftWeekendPayments: true });
result.firstDayBelowFloor; // "2025-02-14" or null
result.runwayDays;         // days from the start date to that day, or null
result.lowest;             // { date, balance }
result.ledger;             // one entry per day: date, entries, closingBalance
```

A `Plan` holds the base currency, starting balances per currency and their as-of date, the floor, exchange rates, invoices, recurring income, recurring expenses and one-offs (see `types.ts`). A `Scenario` is a named list of overlays applied on top of a plan; the plan is never modified.

## Engine rules

### Money

- Amounts are integers in minor units (cents, kobo, pence). Floats are rejected.
- Every amount carries an ISO 4217 code. Supported: CAD, USD, GBP, EUR, NGN (2 decimal places) and JPY (0).
- Invoices and recurring items hold positive amounts; the item's kind sets the sign. One-offs hold signed amounts.

### Calendar dates

- Dates are `YYYY-MM-DD` strings handled by the helpers in `dates.ts` (add days, add months, day of week, compare, days between). Arithmetic runs on a day count, with no `Date` object and no time zone.
- Monthly, quarterly and yearly schedules clamp to month end and always add to the anchor, so a monthly item anchored on 31 Jan falls on 28 or 29 Feb and returns to 31 Mar. A yearly item anchored on 29 Feb falls on 28 Feb in common years.
- An end date is inclusive.

### Conversion and rounding

- Rates are entered by the user as `{ from, to, rate, asOf }`. When a pair has several rates, the one with the latest `asOf` is used.
- Lookup order: a direct rate, the inverse of a rate entered the other way round, then a two-step route through the base currency.
- A missing rate throws `MissingRateError` naming the pair. It never becomes a silent zero.
- Conversion uses exact BigInt fractions built from the decimal text of each rate, and rounds once at the end, half to even, at the minor-unit precision of the target currency (0.5 rounds to 0, 1.5 to 2, 2.5 to 2).
- Each ledger entry is converted and rounded on its own, and starting balances are converted the same way, so the ledger is an exact integer sum. All ledger figures are in the base currency.

### Forecast window

- The ledger covers `horizonDays` days starting on the start date. The last day is `start + horizonDays - 1`; an entry on that day counts and one the day after does not.
- Starting balances are the balance at the end of the as-of date. Anything dated on or before it is assumed to be in them already. The start date must not be earlier than the as-of date. Entries between the as-of date and the start date are folded into `openingBalance`.
- Closing balance is judged after all of a day's entries are netted. A day is below the floor when its closing balance is strictly less than the floor.
- `runwayDays` is the number of days from the start date to the first day below the floor (0 if the first day already is), or `null` when the balance stays at or above the floor for the whole horizon.

### Invoices

- Expected payment date is the override if present, otherwise issue date plus terms.
- Paid invoices are excluded from the future. A paid invoice dated after the as-of date is the one exception: its cash is not in the starting balance, so it counts on its paid date.
- Draft invoices are excluded unless the `includeDrafts` option is set.
- An unpaid invoice already past due on the as-of date is assumed to arrive the day after it. Set an expected paid date to say otherwise.

### Weekend shift

With `shiftWeekendPayments`, income (invoices, recurring income, positive one-offs) landing on a Saturday or Sunday moves to the next Monday. Expenses never move. A shifted payment that lands after the horizon is not counted.

### Scenario overlays

| Overlay | Effect |
| --- | --- |
| `delayInvoice` | Moves an invoice's expected payment date by N days (negative moves it earlier). Repeated delays add up. Not allowed on a paid invoice. |
| `markUnpaid` | Removes the invoice's receipt, as if the client never pays. Refused for an invoice already paid on or before the as-of date. |
| `changeAmount` | Replaces an item's amount, for every occurrence of a recurring item. The last overlay wins. |
| `skipOccurrence` | Drops one occurrence, named by its scheduled date (before any weekend shift). The date must be a real occurrence. |
| `addOneOff` | Adds a one-off the plan does not hold. Its id must be new. |

An overlay that cannot mean anything (unknown id, impossible date) throws `ForecastError` instead of being ignored.

## Roadmap

1. Bank CSV import with category rules
2. Tax set-aside rule per income
3. Invoice reminders by expected paid date
4. PWA offline install
5. Command menu and keyboard shortcuts for adding items
