import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BalanceChart, Button, Dialog, EmptyState, Field, MoneyInput, Select, Table, Tabs } from "@/ui";

function Money({ onChange = () => {} }: { onChange?: (amount: number | null, currency: string) => void }) {
  const [state, setState] = useState<{ amount: number | null; currency: string }>({ amount: null, currency: "CAD" });
  return (
    <MoneyInput
      label="Amount"
      amount={state.amount}
      currency={state.currency}
      onChange={(amount, currency) => {
        setState({ amount, currency });
        onChange(amount, currency);
      }}
    />
  );
}

describe("MoneyInput", () => {
  it("keeps only valid characters and reports minor units", async () => {
    const onChange = vi.fn();
    render(<Money onChange={onChange} />);
    await userEvent.type(screen.getByLabelText("Amount"), "12a.345");
    expect(screen.getByLabelText("Amount")).toHaveValue("12.34");
    expect(onChange).toHaveBeenLastCalledWith(1234, "CAD");
  });

  it("drops decimals when the currency has none", async () => {
    render(<Money />);
    await userEvent.type(screen.getByLabelText("Amount"), "12.5");
    await userEvent.selectOptions(screen.getByLabelText("Amount currency"), "JPY");
    expect(screen.getByLabelText("Amount")).toHaveValue("12");
  });
});

describe("Field", () => {
  it("shows its error through an alert tied to the input", () => {
    render(<Field label="Client" value="" onValueChange={() => {}} error="Enter a client name." />);
    expect(screen.getByLabelText("Client")).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a client name.");
  });
});

describe("Select", () => {
  it("reports the chosen value", async () => {
    const onValueChange = vi.fn();
    render(<Select label="Cadence" value="monthly" options={[{ value: "monthly", label: "Monthly" }, { value: "weekly", label: "Weekly" }]} onValueChange={onValueChange} />);
    await userEvent.selectOptions(screen.getByLabelText("Cadence"), "weekly");
    expect(onValueChange).toHaveBeenCalledWith("weekly");
  });
});

describe("Tabs", () => {
  it("moves selection with the arrow keys and wraps", async () => {
    const onChange = vi.fn();
    render(<Tabs label="Sections" tabs={[{ id: "a", label: "A" }, { id: "b", label: "B" }]} value="a" onChange={onChange} />);
    screen.getByRole("tab", { name: "A" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("b");
    await userEvent.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("b");
  });
});

describe("Dialog", () => {
  it("takes focus, closes on Escape and returns focus to the opener", async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)}>Open</Button>
          {open ? (
            <Dialog title="Add" onClose={() => setOpen(false)}>
              <Field label="Name" value="" onValueChange={() => {}} />
            </Dialog>
          ) : null}
        </>
      );
    }
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog", { name: "Add" })).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("keeps Tab inside the dialog", async () => {
    render(
      <Dialog title="Add" onClose={() => {}} footer={<Button>Done</Button>}>
        <Field label="Name" value="" onValueChange={() => {}} />
      </Dialog>,
    );
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });
});

describe("Table and EmptyState", () => {
  it("renders labelled cells and row actions", () => {
    render(<Table caption="Bills" columns={[{ key: "n", header: "Name", render: (r: { n: string }) => r.n }]} rows={[{ n: "Rent" }]} rowKey={(r) => r.n} actions={() => <Button>Edit</Button>} />);
    expect(screen.getByRole("columnheader", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Rent" })).toHaveAttribute("data-label", "Name");
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("announces an error state", () => {
    render(<EmptyState title="Could not load" tone="error">Try again.</EmptyState>);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");
  });
});

describe("BalanceChart", () => {
  const points = ["2026-03-01", "2026-03-02", "2026-03-03"].map((date, i) => ({ date, balance: 100_000 + i * 50_000 }));

  it("draws the line and the floor, and reads a day with the keyboard", () => {
    const { container } = render(<BalanceChart label="Daily balance" series={[{ id: "base", label: "Base plan", kind: "base", points }]} floor={50_000} currency="CAD" />);
    expect(container.querySelectorAll("path.rw-chart__line")).toHaveLength(1);
    expect(container.querySelectorAll("line.rw-chart__floor").length).toBeGreaterThan(0);
    const svg = screen.getByRole("img", { name: "Daily balance" });
    fireEvent.keyDown(svg, { key: "End" });
    expect(screen.getByText(/Tue, Mar 3, 2026: CA\$2,000\.00/)).toBeInTheDocument();
  });

  it("draws one line per series", () => {
    const { container } = render(
      <BalanceChart label="Compare" series={[{ id: "a", label: "Base plan", kind: "base", points }, { id: "b", label: "Late", kind: "scenario", points }]} floor={0} currency="CAD" />,
    );
    expect(container.querySelectorAll("path.rw-chart__line")).toHaveLength(2);
  });
});
