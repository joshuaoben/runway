import { describe, expect, it } from "vitest";
import { analyse, compareLine, expectedPaidDate, headline } from "@/lib/analysis";
import { sampleData } from "@/lib/store";

const TODAY = "2026-03-10";
const data = sampleData(TODAY);

describe("analysis", () => {
  it("answers 'stays above' for the sample base plan", () => {
    const base = analyse(data.plan, null, TODAY, data.settings);
    expect(base.ok && headline(base.result)).toMatchObject({ tone: "good", text: "Your balance stays above your floor for 90 days" });
  });

  it("names the shortfall date under the late-payment scenario and compares it with the base", () => {
    const base = analyse(data.plan, null, TODAY, data.settings);
    const late = analyse(data.plan, data.scenarios[0], TODAY, data.settings);
    if (!base.ok || !late.ok) throw new Error("forecast failed");
    expect(headline(late.result).tone).toBe("bad");
    expect(headline(late.result).text).toMatch(/^Drops below your floor on /);
    expect(compareLine(base.result, late.result)).toMatch(/base plan does not/);
  });

  it("turns engine refusals into a message", () => {
    const plan = { ...data.plan, invoices: [{ ...data.plan.invoices[0], currency: "USD" }] };
    const result = analyse(plan, null, TODAY, data.settings);
    expect(result).toEqual({ ok: false, message: "No exchange rate available to convert USD to CAD" });
  });

  it("computes an invoice's expected paid date from terms, with an override winning", () => {
    const invoice = data.plan.invoices[0];
    expect(expectedPaidDate(invoice)).toBe("2026-03-20");
    expect(expectedPaidDate({ ...invoice, expectedPaidDate: "2026-04-01" })).toBe("2026-04-01");
    expect(expectedPaidDate({ ...invoice, status: { kind: "paid", paidDate: "2026-03-12" } })).toBe("2026-03-12");
  });
});
