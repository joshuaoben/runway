import { describe, expect, it } from "vitest";
import { DocumentError, migrate, parseDocument, sampleData, serialise, SCHEMA_VERSION } from "@/lib/store";

const data = sampleData("2026-03-10");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

function mutate(edit: (doc: Loose) => void): string {
  const doc = JSON.parse(serialise(data));
  edit(doc);
  return JSON.stringify(doc);
}

describe("serialise and parse", () => {
  it("round-trips the plan, scenarios and settings exactly", () => {
    expect(parseDocument(serialise(data))).toEqual(data);
  });

  it("writes the app name and the current version", () => {
    const doc = JSON.parse(serialise(data));
    expect(doc.app).toBe("runway");
    expect(doc.version).toBe(SCHEMA_VERSION);
  });
});

describe("validation", () => {
  it.each([
    ["text that is not JSON", "{not json", /not valid JSON/],
    ["a list instead of an object", "[]", /must be an object/],
    ["another app's file", JSON.stringify({ app: "other", version: 1 }), /not a Runway file/],
    ["a version from the future", mutate((d) => (d.version = 99)), /newer Runway/],
    ["a fractional amount", mutate((d) => (d.plan.invoices[0].amount = 10.5)), /integer number of minor units/],
    ["an unknown currency", mutate((d) => (d.plan.baseCurrency = "XXX")), /Unsupported currency/],
    ["a missing list", mutate((d) => delete d.plan.invoices), /plan\.invoices must be a list/],
    ["a bad date", mutate((d) => (d.plan.invoices[0].issueDate = "2026-02-30")), /real calendar date/],
    ["a repeated id", mutate((d) => (d.plan.oneOffs[0].id = d.plan.invoices[0].id)), /more than once/],
    ["an unknown change", mutate((d) => (d.scenarios[0].overlays[0].type = "explode")), /not a known change/],
    ["a repeated scenario name", mutate((d) => d.scenarios.push(d.scenarios[0])), /Two scenarios/],
    ["a bad horizon", mutate((d) => (d.settings.horizonDays = 0)), /horizonDays/],
  ])("rejects %s with a plain message", (_name, text, message) => {
    expect(() => parseDocument(text)).toThrow(DocumentError);
    expect(() => parseDocument(text)).toThrow(message);
  });
});

describe("migration", () => {
  it("upgrades an unversioned file by adding default settings", () => {
    const old = JSON.parse(serialise(data));
    delete old.version;
    delete old.settings;
    const upgraded = migrate(old);
    expect(upgraded.version).toBe(SCHEMA_VERSION);
    expect(upgraded.settings).toEqual({ horizonDays: 90, shiftWeekendPayments: true, includeDrafts: false });
    expect(parseDocument(JSON.stringify(old)).plan).toEqual(data.plan);
  });

  it("leaves a current file as it is", () => {
    const current = JSON.parse(serialise(data));
    expect(migrate(current)).toEqual(current);
  });
});
