import { describe, expect, it } from "vitest";
import { clearData, loadData, saveData, sampleData } from "@/lib/store";

describe("IndexedDB store", () => {
  it("returns null before anything is saved", async () => {
    expect(await loadData()).toBeNull();
  });

  it("loads what was saved, and a later save replaces it", async () => {
    const data = sampleData("2026-03-10");
    await saveData(data);
    expect(await loadData()).toEqual(data);
    const changed = { ...data, plan: { ...data.plan, floor: 1 } };
    await saveData(changed);
    expect((await loadData())?.plan.floor).toBe(1);
  });

  it("clears the record", async () => {
    await saveData(sampleData("2026-03-10"));
    await clearData();
    expect(await loadData()).toBeNull();
  });
});
