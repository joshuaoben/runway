import { ForecastError, validatePlan, type Overlay, type Plan, type Scenario } from "@/lib/forecast";

export const DOCUMENT_APP = "runway";
export const SCHEMA_VERSION = 1;

export const HORIZON_CHOICES = [60, 90, 180, 365] as const;

/** How the forecast is read; saved with the plan so a reload shows the same picture. */
export interface Settings {
  horizonDays: number;
  shiftWeekendPayments: boolean;
  includeDrafts: boolean;
}

/** Everything Runway keeps for one person. */
export interface AppData {
  plan: Plan;
  scenarios: Scenario[];
  settings: Settings;
}

/** The file format written by export and the record kept in IndexedDB. */
export interface RunwayDocument extends AppData {
  app: typeof DOCUMENT_APP;
  version: number;
}

export const DEFAULT_SETTINGS: Settings = { horizonDays: 90, shiftWeekendPayments: true, includeDrafts: false };

/** Raised for a file or record that is not a usable Runway document. The message is for people. */
export class DocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocumentError";
  }
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function obj(value: unknown, path: string): Obj {
  if (!isObj(value)) throw new DocumentError(`${path} must be an object.`);
  return value;
}

function arr(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new DocumentError(`${path} must be a list.`);
  return value;
}

function str(o: Obj, key: string, path: string): string {
  const value = o[key];
  if (typeof value !== "string" || value.trim() === "") throw new DocumentError(`${path}.${key} must be text.`);
  return value;
}

function num(o: Obj, key: string, path: string): number {
  const value = o[key];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new DocumentError(`${path}.${key} must be a number.`);
  return value;
}

function optStr(o: Obj, key: string, path: string): string | undefined {
  return o[key] === undefined ? undefined : str(o, key, path);
}

function bool(o: Obj, key: string, path: string): boolean {
  if (typeof o[key] !== "boolean") throw new DocumentError(`${path}.${key} must be true or false.`);
  return o[key];
}

function readMoney(value: unknown, path: string): { amount: number; currency: string } {
  const o = obj(value, path);
  return { amount: num(o, "amount", path), currency: str(o, "currency", path) };
}

function readStatus(value: unknown, path: string): Plan["invoices"][number]["status"] {
  const o = obj(value, path);
  const kind = str(o, "kind", path);
  if (kind === "draft" || kind === "sent") return { kind };
  if (kind === "paid") return { kind, paidDate: str(o, "paidDate", path) };
  throw new DocumentError(`${path}.kind must be draft, sent or paid.`);
}

function readRecurring(value: unknown, path: string): Plan["recurringIncome"][number] {
  const o = obj(value, path);
  const endDate = optStr(o, "endDate", path);
  return {
    id: str(o, "id", path),
    label: str(o, "label", path),
    amount: num(o, "amount", path),
    currency: str(o, "currency", path),
    cadence: str(o, "cadence", path) as Plan["recurringIncome"][number]["cadence"],
    anchorDate: str(o, "anchorDate", path),
    ...(endDate !== undefined ? { endDate } : {}),
  };
}

function readOneOff(value: unknown, path: string): Plan["oneOffs"][number] {
  const o = obj(value, path);
  return {
    id: str(o, "id", path),
    label: str(o, "label", path),
    amount: num(o, "amount", path),
    currency: str(o, "currency", path),
    date: str(o, "date", path),
  };
}

function readPlan(value: unknown): Plan {
  const o = obj(value, "plan");
  const list = (key: string): unknown[] => arr(o[key], `plan.${key}`);
  const plan: Plan = {
    baseCurrency: str(o, "baseCurrency", "plan"),
    startingBalances: list("startingBalances").map((b, i) => readMoney(b, `plan.startingBalances[${i}]`)),
    balancesAsOf: str(o, "balancesAsOf", "plan"),
    floor: num(o, "floor", "plan"),
    exchangeRates: list("exchangeRates").map((r, i) => {
      const p = `plan.exchangeRates[${i}]`;
      const ro = obj(r, p);
      return { from: str(ro, "from", p), to: str(ro, "to", p), rate: num(ro, "rate", p), asOf: str(ro, "asOf", p) };
    }),
    invoices: list("invoices").map((v, i) => {
      const p = `plan.invoices[${i}]`;
      const io = obj(v, p);
      const expectedPaidDate = optStr(io, "expectedPaidDate", p);
      return {
        id: str(io, "id", p),
        client: str(io, "client", p),
        amount: num(io, "amount", p),
        currency: str(io, "currency", p),
        issueDate: str(io, "issueDate", p),
        termsDays: num(io, "termsDays", p),
        ...(expectedPaidDate !== undefined ? { expectedPaidDate } : {}),
        status: readStatus(io.status, `${p}.status`),
      };
    }),
    recurringIncome: list("recurringIncome").map((v, i) => readRecurring(v, `plan.recurringIncome[${i}]`)),
    recurringExpenses: list("recurringExpenses").map((v, i) => readRecurring(v, `plan.recurringExpenses[${i}]`)),
    oneOffs: list("oneOffs").map((v, i) => readOneOff(v, `plan.oneOffs[${i}]`)),
  };
  return plan;
}

function readOverlay(value: unknown, path: string): Overlay {
  const o = obj(value, path);
  const type = str(o, "type", path);
  switch (type) {
    case "delayInvoice":
      return { type, invoiceId: str(o, "invoiceId", path), days: num(o, "days", path) };
    case "markUnpaid":
      return { type, invoiceId: str(o, "invoiceId", path) };
    case "changeAmount":
      return { type, itemId: str(o, "itemId", path), amount: num(o, "amount", path) };
    case "skipOccurrence":
      return { type, itemId: str(o, "itemId", path), date: str(o, "date", path) };
    case "addOneOff":
      return { type, oneOff: readOneOff(o.oneOff, `${path}.oneOff`) };
    default:
      throw new DocumentError(`${path}.type is not a known change: ${type}.`);
  }
}

function readScenarios(value: unknown): Scenario[] {
  const names = new Set<string>();
  return arr(value, "scenarios").map((v, i) => {
    const path = `scenarios[${i}]`;
    const o = obj(v, path);
    const name = str(o, "name", path);
    if (names.has(name)) throw new DocumentError(`Two scenarios are named "${name}".`);
    names.add(name);
    return { name, overlays: arr(o.overlays, `${path}.overlays`).map((x, j) => readOverlay(x, `${path}.overlays[${j}]`)) };
  });
}

function readSettings(value: unknown): Settings {
  const o = obj(value, "settings");
  const horizonDays = num(o, "horizonDays", "settings");
  if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 3660) {
    throw new DocumentError("settings.horizonDays must be a whole number of days between 1 and 3660.");
  }
  return {
    horizonDays,
    shiftWeekendPayments: bool(o, "shiftWeekendPayments", "settings"),
    includeDrafts: bool(o, "includeDrafts", "settings"),
  };
}

/** Each step upgrades a document one version; the key is the version it upgrades from. */
const MIGRATIONS: Record<number, (doc: Obj) => Obj> = {
  // Version 0 had no settings; the engine defaults apply.
  0: (doc) => ({ ...doc, version: 1, settings: { ...DEFAULT_SETTINGS } }),
};

/** Brings an older document up to the current version. Unversioned documents are version 0. */
export function migrate(raw: unknown): Obj {
  let doc = obj(raw, "The file");
  if (doc.app !== DOCUMENT_APP) throw new DocumentError("This is not a Runway file.");
  const version = doc.version === undefined ? 0 : doc.version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    throw new DocumentError("The file version is not a whole number.");
  }
  if (version > SCHEMA_VERSION) {
    throw new DocumentError(`This file was saved by a newer Runway (version ${version}). Update Runway to open it.`);
  }
  for (let v = version; v < SCHEMA_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new DocumentError(`No way to upgrade a version ${v} file.`);
    doc = step(doc);
  }
  return doc;
}

/** Checks a migrated document field by field and against the engine's own plan rules. */
export function validateDocument(doc: Obj): AppData {
  const plan = readPlan(doc.plan);
  try {
    validatePlan(plan);
  } catch (error) {
    if (error instanceof ForecastError) throw new DocumentError(`The plan is not valid. ${error.message}`);
    throw error;
  }
  return { plan, scenarios: readScenarios(doc.scenarios), settings: readSettings(doc.settings) };
}

/** Text of the export file and of the IndexedDB record. */
export function serialise(data: AppData): string {
  const doc: RunwayDocument = {
    app: DOCUMENT_APP,
    version: SCHEMA_VERSION,
    plan: data.plan,
    scenarios: data.scenarios,
    settings: data.settings,
  };
  return JSON.stringify(doc, null, 2);
}

/** Reads, migrates and validates document text. Throws DocumentError with a plain message. */
export function parseDocument(text: string): AppData {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new DocumentError("This file is not valid JSON, so it cannot be a Runway file.");
  }
  return validateDocument(migrate(raw));
}
