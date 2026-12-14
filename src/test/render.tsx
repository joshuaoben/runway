import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";
import type { Invoice, OneOff } from "@/lib/forecast";
import { emptyData, saveData, type AppData } from "@/lib/store";
import { RunwayProvider } from "@/state/runway-state";
import { ExportButton, ImportButton } from "@/features/shell/DataControls";
import { RunwayGate } from "@/features/shell/RunwayGate";

export const TODAY = "2026-03-10";

/** Holds the clock at TODAY (noon, local) without touching timers, so IndexedDB still runs. */
export function freezeToday(): void {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 2, 10, 12) });
}

export function unfreeze(): void {
  vi.useRealTimers();
}

/** A CAD plan of 1,000.00 with a 500.00 floor, dated TODAY. */
export function basePlan(overrides: { invoices?: Invoice[]; oneOffs?: OneOff[] } = {}): AppData {
  const data = emptyData(TODAY);
  return {
    ...data,
    plan: {
      ...data.plan,
      startingBalances: [{ amount: 100_000, currency: "CAD" }],
      floor: 50_000,
      invoices: overrides.invoices ?? [],
      oneOffs: overrides.oneOffs ?? [],
    },
  };
}

/** Renders screens inside the real provider and gate, with `saved` already in IndexedDB. */
export async function renderApp(ui: ReactNode, saved?: AppData) {
  if (saved) await saveData(saved);
  return render(
    <RunwayProvider>
      <ExportButton />
      <ImportButton />
      <RunwayGate>{ui}</RunwayGate>
    </RunwayProvider>,
  );
}
