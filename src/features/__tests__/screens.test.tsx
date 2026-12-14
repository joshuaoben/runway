import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Invoice } from "@/lib/forecast";
import { loadData, serialise, sampleData } from "@/lib/store";
import { OverviewScreen } from "@/features/overview/OverviewScreen";
import { PlanScreen } from "@/features/plan/PlanScreen";
import { ScenariosScreen } from "@/features/scenarios/ScenariosScreen";
import { basePlan, freezeToday, renderApp, TODAY, unfreeze } from "@/test/render";

beforeEach(freezeToday);
afterEach(unfreeze);

const clientX: Invoice = {
  id: "inv-x",
  client: "Client X",
  amount: 200_000,
  currency: "CAD",
  issueDate: TODAY,
  termsDays: 5,
  status: { kind: "sent" },
};

const headline = () => screen.findByRole("heading", { level: 1 });

describe("first run", () => {
  it("offers a sample plan and an empty start, then shows the headline and saves the plan", async () => {
    await renderApp(<OverviewScreen />);
    expect(await screen.findByRole("button", { name: "Use the sample plan" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start empty" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Use the sample plan" }));
    expect((await headline()).textContent).toBe("Your balance stays above your floor for 90 days");
    expect(screen.getByRole("img", { name: /Daily balance for the next 90 days/ })).toBeInTheDocument();
    await waitFor(async () => expect((await loadData())?.plan.invoices[0].client).toBe("Client A"));
  });

  it("starts empty with a designed empty overview", async () => {
    await renderApp(<OverviewScreen />);
    await userEvent.click(await screen.findByRole("button", { name: "Start empty" }));
    expect(await screen.findByText("Nothing planned yet")).toBeInTheDocument();
  });

  it("reaches the first-run screen from a returning visit only when nothing is saved", async () => {
    await renderApp(<OverviewScreen />, basePlan());
    expect((await headline()).textContent).toMatch(/stays above your floor/);
    expect(screen.queryByRole("button", { name: "Use the sample plan" })).toBeNull();
  });

  it("explains an unreadable saved record instead of crashing", async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("runway", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("documents");
      open.onsuccess = () => {
        const tx = open.result.transaction("documents", "readwrite");
        tx.objectStore("documents").put("{broken", "current");
        tx.oncomplete = () => {
          open.result.close();
          resolve();
        };
      };
      open.onerror = () => reject(open.error);
    });
    await renderApp(<OverviewScreen />);
    expect(await screen.findByText("Your saved plan could not be opened")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/not valid JSON/);
  });
});

describe("adding an invoice", () => {
  const shortfall = basePlan({ oneOffs: [{ id: "one-bill", label: "Tax bill", amount: -80_000, currency: "CAD", date: "2026-03-20" }] });

  it("updates the headline from a shortfall date to staying above the floor", async () => {
    await renderApp(<OverviewScreen />, shortfall);
    expect((await headline()).textContent).toBe("Drops below your floor on Fri, Mar 20, 2026");

    await userEvent.click(screen.getByRole("button", { name: "Add invoice" }));
    const dialog = screen.getByRole("dialog", { name: "Add invoice" });
    await userEvent.type(within(dialog).getByLabelText("Client"), "Client X");
    await userEvent.type(within(dialog).getByLabelText("Amount"), "2000");
    const terms = within(dialog).getByLabelText("Terms in days");
    await userEvent.clear(terms);
    await userEvent.type(terms, "5");
    expect(within(dialog).getByText("Expected paid Sun, Mar 15, 2026")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Add invoice" }));

    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your balance stays above your floor for 90 days"));
    await waitFor(async () => expect((await loadData())?.plan.invoices).toHaveLength(1));
  });

  it("does not show an error on the first keystroke, only after leaving the field, and refuses an incomplete form", async () => {
    await renderApp(<OverviewScreen />, shortfall);
    await userEvent.click(await screen.findByRole("button", { name: "Add invoice" }));
    const dialog = screen.getByRole("dialog");
    const client = within(dialog).getByLabelText("Client");
    await userEvent.type(client, "A");
    await userEvent.clear(client);
    expect(within(dialog).queryByText("Enter who owes this money.")).toBeNull();
    await userEvent.tab();
    expect(within(dialog).getByText("Enter who owes this money.")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Add invoice" }));
    expect(within(dialog).getByText("Enter an amount, like 1200.00.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect((await loadData())?.plan.invoices).toHaveLength(0);
  });
});

describe("plan editor", () => {
  it("lists invoices with the expected paid date computed from terms", async () => {
    await renderApp(<PlanScreen />, basePlan({ invoices: [clientX] }));
    const row = (await screen.findByRole("cell", { name: "Client X" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("Net 5")).toBeInTheDocument();
    expect(within(row).getByText("Mar 15, 2026")).toBeInTheDocument();
  });

  it("deletes with an undo that brings the row back", async () => {
    await renderApp(<PlanScreen />, basePlan({ invoices: [clientX] }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete Client X invoice" }));
    expect(screen.queryByRole("cell", { name: "Client X" })).toBeNull();
    expect(screen.getByText("No invoices yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("cell", { name: "Client X" })).toBeInTheDocument();
    await waitFor(async () => expect((await loadData())?.plan.invoices).toHaveLength(1));
  });

  it("switches tabs by keyboard and adds a bill", async () => {
    await renderApp(<PlanScreen />, basePlan());
    (await screen.findByRole("tab", { name: "Invoices" })).focus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Bills" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("button", { name: "Add bill" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Rent");
    await userEvent.type(within(dialog).getByLabelText("Amount"), "2400");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add bill" }));
    expect(await screen.findByRole("cell", { name: "Rent" })).toBeInTheDocument();
    expect((await loadData())?.plan.recurringExpenses[0]).toMatchObject({ label: "Rent", amount: 240_000, cadence: "monthly" });
  });
});

describe("scenarios", () => {
  const later = basePlan({
    invoices: [clientX],
    oneOffs: [
      { id: "one-a", label: "Tax", amount: -150_000, currency: "CAD", date: "2026-04-01" },
      { id: "one-b", label: "Laptop", amount: -150_000, currency: "CAD", date: "2026-04-20" },
    ],
  });

  it("moves the shortfall date when a client pays 30 days late", async () => {
    await renderApp(<ScenariosScreen />, later);
    await userEvent.click((await screen.findAllByRole("button", { name: "New scenario" }))[0]);
    await userEvent.type(screen.getByLabelText("Name"), "Client X late{Enter}");

    await userEvent.click(await screen.findByRole("button", { name: "Add a change" }));
    const dialog = screen.getByRole("dialog", { name: "Add a change" });
    await userEvent.selectOptions(within(dialog).getByLabelText("Invoice"), "inv-x");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add change" }));

    expect(await screen.findByText("Client X pays 30 days late")).toBeInTheDocument();
    expect(screen.getByText("Drops below your floor on Mon, Apr 20, 2026")).toBeInTheDocument();
    expect(screen.getByText("Drops below your floor on Wed, Apr 1, 2026")).toBeInTheDocument();
    expect(screen.getByText(/The shortfall moves 19 days earlier/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /base plan and Client X late/ })).toBeInTheDocument();
    await waitFor(async () => expect((await loadData())?.scenarios[0].overlays).toHaveLength(1));
  });

  it("refuses a delay with no invoice chosen", async () => {
    await renderApp(<ScenariosScreen />, { ...later, scenarios: [{ name: "Empty", overlays: [] }] });
    await userEvent.click(await screen.findByRole("button", { name: "Add a change" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add change" }));
    expect(within(dialog).getByText("Choose an invoice.")).toBeInTheDocument();
  });

  it("drops scenario changes that point at an invoice when it is deleted", async () => {
    const data = { ...later, scenarios: [{ name: "Late", overlays: [{ type: "delayInvoice" as const, invoiceId: "inv-x", days: 30 }] }] };
    await renderApp(
      <>
        <PlanScreen />
        <ScenariosScreen />
      </>,
      data,
    );
    await userEvent.click(await screen.findByRole("button", { name: "Delete Client X invoice" }));
    expect(await screen.findByText("No changes yet")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Client X pays 30 days late")).toBeInTheDocument();
  });
});

describe("import and export", () => {
  const upload = (name: string, text: string) =>
    userEvent.upload(screen.getByLabelText("Plan file to import"), new File([text], name, { type: "application/json" }));

  it("rejects a bad file with the reason and keeps the current plan", async () => {
    await renderApp(<OverviewScreen />, basePlan());
    await headline();
    await upload("broken.json", "{ this is not json");
    const dialog = await screen.findByRole("dialog", { name: "That file was not imported" });
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/not valid JSON/);
    expect(within(dialog).getByText("Your current plan is unchanged.")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect((await headline()).textContent).toMatch(/stays above/);
    expect((await loadData())?.plan.floor).toBe(50_000);
  });

  it("names the field in a file that parses but breaks the plan rules", async () => {
    await renderApp(<OverviewScreen />, basePlan());
    await headline();
    const doc = JSON.parse(serialise(basePlan()));
    doc.plan.floor = 1.5;
    await upload("float.json", JSON.stringify(doc));
    expect(await screen.findByRole("alert")).toHaveTextContent(/integer number of minor units/);
  });

  it("imports a valid file, replaces the plan and offers undo", async () => {
    await renderApp(<OverviewScreen />, basePlan());
    await headline();
    await upload("sample.json", serialise(sampleData(TODAY)));
    await act(async () => {});
    await waitFor(async () => expect((await loadData())?.plan.invoices[0].client).toBe("Client A"));
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(async () => expect((await loadData())?.plan.invoices).toHaveLength(0));
  });
});
