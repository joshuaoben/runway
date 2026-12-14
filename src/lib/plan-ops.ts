import type { Invoice, OneOff, Overlay, Plan, RecurringExpense, RecurringIncome, Scenario } from "@/lib/forecast";
import { formatDay } from "@/lib/format";
import type { AppData, Settings } from "@/lib/store";

/** Every function here returns new data and leaves its input untouched. */

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((existing) => existing.id === item.id)
    ? list.map((existing) => (existing.id === item.id ? item : existing))
    : [...list, item];
}

export function patchPlan(data: AppData, patch: Partial<Plan>): AppData {
  return { ...data, plan: { ...data.plan, ...patch } };
}

export function patchSettings(data: AppData, patch: Partial<Settings>): AppData {
  return { ...data, settings: { ...data.settings, ...patch } };
}

export const upsertInvoice = (data: AppData, item: Invoice): AppData =>
  patchPlan(data, { invoices: upsert(data.plan.invoices, item) });

export const upsertIncome = (data: AppData, item: RecurringIncome): AppData =>
  patchPlan(data, { recurringIncome: upsert(data.plan.recurringIncome, item) });

export const upsertExpense = (data: AppData, item: RecurringExpense): AppData =>
  patchPlan(data, { recurringExpenses: upsert(data.plan.recurringExpenses, item) });

export const upsertOneOff = (data: AppData, item: OneOff): AppData =>
  patchPlan(data, { oneOffs: upsert(data.plan.oneOffs, item) });

function overlayTarget(overlay: Overlay): string | null {
  switch (overlay.type) {
    case "delayInvoice":
    case "markUnpaid":
      return overlay.invoiceId;
    case "changeAmount":
    case "skipOccurrence":
      return overlay.itemId;
    case "addOneOff":
      return null;
  }
}

/** Removes a plan item and every scenario change that points at it, so no scenario is left dangling. */
export function removeItem(data: AppData, id: string): AppData {
  const { plan } = data;
  return {
    ...data,
    plan: {
      ...plan,
      invoices: plan.invoices.filter((x) => x.id !== id),
      recurringIncome: plan.recurringIncome.filter((x) => x.id !== id),
      recurringExpenses: plan.recurringExpenses.filter((x) => x.id !== id),
      oneOffs: plan.oneOffs.filter((x) => x.id !== id),
    },
    scenarios: data.scenarios.map((s) => ({ ...s, overlays: s.overlays.filter((o) => overlayTarget(o) !== id) })),
  };
}

export function removeBalance(data: AppData, currency: string): AppData {
  return patchPlan(data, { startingBalances: data.plan.startingBalances.filter((b) => b.currency !== currency) });
}

export function upsertBalance(data: AppData, currency: string, amount: number, previousCurrency?: string): AppData {
  const kept = data.plan.startingBalances.filter((b) => b.currency !== (previousCurrency ?? currency) && b.currency !== currency);
  return patchPlan(data, { startingBalances: [...kept, { currency, amount }] });
}

export function addScenario(data: AppData, scenario: Scenario): AppData {
  return { ...data, scenarios: [...data.scenarios, scenario] };
}

export function removeScenario(data: AppData, name: string): AppData {
  return { ...data, scenarios: data.scenarios.filter((s) => s.name !== name) };
}

export function renameScenario(data: AppData, from: string, to: string): AppData {
  return { ...data, scenarios: data.scenarios.map((s) => (s.name === from ? { ...s, name: to } : s)) };
}

export function addOverlay(data: AppData, name: string, overlay: Overlay): AppData {
  return { ...data, scenarios: data.scenarios.map((s) => (s.name === name ? { ...s, overlays: [...s.overlays, overlay] } : s)) };
}

export function removeOverlay(data: AppData, name: string, index: number): AppData {
  return {
    ...data,
    scenarios: data.scenarios.map((s) => (s.name === name ? { ...s, overlays: s.overlays.filter((_, i) => i !== index) } : s)),
  };
}

/** One line saying what a change does, in the person's own item names. */
export function describeOverlay(plan: Plan, overlay: Overlay, format: (amount: number, currency: string) => string): string {
  const invoice = (id: string): string => plan.invoices.find((x) => x.id === id)?.client ?? id;
  const item = (id: string): string =>
    plan.invoices.find((x) => x.id === id)?.client ??
    [...plan.recurringIncome, ...plan.recurringExpenses, ...plan.oneOffs].find((x) => x.id === id)?.label ??
    id;
  const currencyOf = (id: string): string =>
    [...plan.invoices, ...plan.recurringIncome, ...plan.recurringExpenses, ...plan.oneOffs].find((x) => x.id === id)?.currency ??
    plan.baseCurrency;
  switch (overlay.type) {
    case "delayInvoice":
      return `${invoice(overlay.invoiceId)} pays ${Math.abs(overlay.days)} days ${overlay.days < 0 ? "early" : "late"}`;
    case "markUnpaid":
      return `${invoice(overlay.invoiceId)} never pays`;
    case "changeAmount":
      return `${item(overlay.itemId)} becomes ${format(overlay.amount, currencyOf(overlay.itemId))}`;
    case "skipOccurrence":
      return `${item(overlay.itemId)} skipped on ${formatDay(overlay.date, { weekday: false })}`;
    case "addOneOff":
      return `${overlay.oneOff.label} on ${formatDay(overlay.oneOff.date, { weekday: false })}: ${format(overlay.oneOff.amount, overlay.oneOff.currency)}`;
  }
}
