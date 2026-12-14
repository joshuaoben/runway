import { describe, expect, it } from "vitest";
import { addOverlay, describeOverlay, removeItem, removeOverlay, upsertBalance, upsertInvoice } from "@/lib/plan-ops";
import { formatMoney } from "@/lib/format";
import { sampleData } from "@/lib/store";

const base = sampleData("2026-03-10");

describe("plan operations", () => {
  it("replaces an item with the same id and appends a new one, without touching the input", () => {
    const first = base.plan.invoices[0];
    const edited = upsertInvoice(base, { ...first, amount: 1 });
    expect(edited.plan.invoices[0].amount).toBe(1);
    expect(base.plan.invoices[0].amount).not.toBe(1);
    expect(upsertInvoice(base, { ...first, id: "new" }).plan.invoices).toHaveLength(base.plan.invoices.length + 1);
  });

  it("removes an item and the scenario changes that point at it", () => {
    const next = removeItem(base, "sample-inv-b");
    expect(next.plan.invoices.map((i) => i.id)).toEqual(["sample-inv-a"]);
    expect(next.scenarios[0].overlays).toEqual([]);
    expect(base.scenarios[0].overlays).toHaveLength(1);
  });

  it("adds and removes scenario changes by position", () => {
    const added = addOverlay(base, base.scenarios[0].name, { type: "markUnpaid", invoiceId: "sample-inv-a" });
    expect(added.scenarios[0].overlays).toHaveLength(2);
    expect(removeOverlay(added, base.scenarios[0].name, 0).scenarios[0].overlays[0].type).toBe("markUnpaid");
  });

  it("sets a balance per currency, replacing the old row when the currency changes", () => {
    const next = upsertBalance(base, "USD", 5, "CAD");
    expect(next.plan.startingBalances).toEqual([{ currency: "USD", amount: 5 }]);
  });

  it("describes a change in the person's own names", () => {
    expect(describeOverlay(base.plan, base.scenarios[0].overlays[0], formatMoney)).toBe("Client B pays 30 days late");
  });
});
