import { compareDates, parseDate } from "./dates";
import { ForecastError } from "./errors";
import { assertMinorUnits, minorUnitExponent } from "./money";
import { isScheduledOn } from "./recurrence";
import type { CalDate, OneOff, Plan, RecurringIncome, Scenario } from "./types";

/** A scenario reduced to lookups the engine reads while it builds events. */
export interface ResolvedScenario {
  invoiceDelays: Map<string, number>;
  unpaidInvoices: Set<string>;
  amounts: Map<string, number>;
  skips: Map<string, Set<CalDate>>;
  extraOneOffs: OneOff[];
}

export function emptyScenario(): ResolvedScenario {
  return {
    invoiceDelays: new Map(),
    unpaidInvoices: new Set(),
    amounts: new Map(),
    skips: new Map(),
    extraOneOffs: [],
  };
}

type Target =
  | { kind: "invoice" }
  | { kind: "recurring"; item: RecurringIncome }
  | { kind: "oneOff"; item: OneOff };

function fail(message: string): never {
  throw new ForecastError("invalid-scenario", message);
}

/**
 * Checks a scenario against a plan and reduces it to lookups. The plan is only
 * read: overlays live in the returned structure, so the same plan can be
 * forecast under any number of scenarios. Overlays that cannot mean anything
 * (an unknown id, a skip of a date the schedule never hits, a delay of an invoice
 * that is already paid) throw ForecastError rather than being ignored. When
 * several overlays target the same thing, delays add up and the last amount wins.
 */
export function resolveScenario(plan: Plan, scenario: Scenario | null): ResolvedScenario {
  const resolved = emptyScenario();
  if (scenario === null) return resolved;

  const invoices = new Map(plan.invoices.map((invoice) => [invoice.id, invoice]));
  const targets = new Map<string, Target>();
  for (const invoice of plan.invoices) targets.set(invoice.id, { kind: "invoice" });
  for (const item of [...plan.recurringIncome, ...plan.recurringExpenses]) targets.set(item.id, { kind: "recurring", item });
  for (const item of plan.oneOffs) targets.set(item.id, { kind: "oneOff", item });

  // Added one-offs go first so other overlays in the same scenario can refer to them.
  for (const overlay of scenario.overlays) {
    if (overlay.type !== "addOneOff") continue;
    const { oneOff } = overlay;
    if (targets.has(oneOff.id)) fail(`Added one-off reuses an existing item id: ${oneOff.id}`);
    minorUnitExponent(oneOff.currency);
    assertMinorUnits(oneOff.amount, `Added one-off ${oneOff.id} amount`);
    parseDate(oneOff.date);
    targets.set(oneOff.id, { kind: "oneOff", item: oneOff });
    resolved.extraOneOffs.push({ ...oneOff });
  }

  for (const overlay of scenario.overlays) {
    switch (overlay.type) {
      case "addOneOff":
        break;
      case "delayInvoice": {
        const invoice = invoices.get(overlay.invoiceId);
        if (!invoice) throw new ForecastError("unknown-item", `No invoice with id ${overlay.invoiceId}`);
        if (!Number.isInteger(overlay.days)) fail(`Delay must be a whole number of days: ${overlay.days}`);
        if (invoice.status.kind === "paid") fail(`Invoice ${invoice.id} is already paid and cannot be delayed`);
        resolved.invoiceDelays.set(invoice.id, (resolved.invoiceDelays.get(invoice.id) ?? 0) + overlay.days);
        break;
      }
      case "markUnpaid": {
        const invoice = invoices.get(overlay.invoiceId);
        if (!invoice) throw new ForecastError("unknown-item", `No invoice with id ${overlay.invoiceId}`);
        if (invoice.status.kind === "paid" && compareDates(invoice.status.paidDate, plan.balancesAsOf) <= 0) {
          fail(`Invoice ${invoice.id} was paid on or before the balance date, so its money is already in the balance`);
        }
        resolved.unpaidInvoices.add(invoice.id);
        break;
      }
      case "changeAmount": {
        const target = targets.get(overlay.itemId);
        if (!target) throw new ForecastError("unknown-item", `No item with id ${overlay.itemId}`);
        assertMinorUnits(overlay.amount, `New amount for ${overlay.itemId}`);
        if (target.kind !== "oneOff" && overlay.amount < 0) {
          fail(`New amount for ${overlay.itemId} must not be negative: ${overlay.amount}`);
        }
        resolved.amounts.set(overlay.itemId, overlay.amount);
        break;
      }
      case "skipOccurrence": {
        const target = targets.get(overlay.itemId);
        if (!target) throw new ForecastError("unknown-item", `No item with id ${overlay.itemId}`);
        parseDate(overlay.date);
        if (target.kind === "invoice") fail(`Invoice ${overlay.itemId} has no occurrences to skip; mark it unpaid instead`);
        const occurs = target.kind === "recurring" ? isScheduledOn(target.item, overlay.date) : target.item.date === overlay.date;
        if (!occurs) fail(`${overlay.itemId} has no occurrence on ${overlay.date}`);
        const dates = resolved.skips.get(overlay.itemId) ?? new Set<CalDate>();
        dates.add(overlay.date);
        resolved.skips.set(overlay.itemId, dates);
        break;
      }
    }
  }
  return resolved;
}
