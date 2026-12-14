"use client";

import { useState, type ReactNode } from "react";
import type { Invoice, OneOff, RecurringExpense, RecurringIncome } from "@/lib/forecast";
import { expectedPaidDate } from "@/lib/analysis";
import { formatDay, formatMoney } from "@/lib/format";
import { patchSettings, removeBalance, removeItem } from "@/lib/plan-ops";
import { HORIZON_CHOICES } from "@/lib/store";
import { Badge, Button, Card, Checkbox, EmptyState, Select, TabPanel, Table, Tabs, type Column } from "@/ui";
import { useReadyData, useRunway } from "@/state/runway-state";
import { BalanceDialog, BasicsDialog, CADENCE_LABELS, InvoiceDialog, OneOffDialog, RateDialog, RecurringDialog } from "./dialogs";

const TABS = [
  { id: "invoices", label: "Invoices" },
  { id: "income", label: "Recurring income" },
  { id: "bills", label: "Bills" },
  { id: "one-offs", label: "One-offs" },
  { id: "balances", label: "Balances and rates" },
];

interface CollectionProps<T> {
  title: string;
  /** Singular noun used in buttons and the undo message, e.g. "invoice". */
  noun: string;
  /** Plural for the empty title; defaults to the noun plus "s". */
  plural?: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  rowName: (row: T) => string;
  empty: ReactNode;
  onDelete: (row: T) => void;
  renderDialog: (editing: T | "new", close: () => void) => ReactNode;
}

/** One list with add, edit, delete and its designed empty state; every plan tab is this component. */
function Collection<T>({ title, noun, plural, rows, columns, rowKey, rowName, empty, onDelete, renderDialog }: CollectionProps<T>) {
  const [editing, setEditing] = useState<T | "new" | null>(null);
  return (
    <Card
      title={title}
      actions={
        <Button variant="primary" onClick={() => setEditing("new")}>
          Add {noun}
        </Button>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title={`No ${plural ?? `${noun}s`} yet`}>{empty}</EmptyState>
      ) : (
        <Table
          caption={title}
          columns={columns}
          rows={rows}
          rowKey={rowKey}
          actions={(row) => (
            <>
              <Button size="small" variant="ghost" onClick={() => setEditing(row)} aria-label={`Edit ${rowName(row)}`}>
                Edit
              </Button>
              <Button size="small" variant="ghost" className="rw-button--danger" onClick={() => onDelete(row)} aria-label={`Delete ${rowName(row)}`}>
                Delete
              </Button>
            </>
          )}
        />
      )}
      {editing !== null ? renderDialog(editing, () => setEditing(null)) : null}
    </Card>
  );
}

function InvoicesTab() {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const columns: Column<Invoice>[] = [
    { key: "client", header: "Client", render: (i) => i.client },
    { key: "amount", header: "Amount", align: "right", render: (i) => formatMoney(i.amount, i.currency) },
    { key: "issued", header: "Issued", render: (i) => formatDay(i.issueDate, { weekday: false }) },
    { key: "terms", header: "Terms", render: (i) => `Net ${i.termsDays}` },
    {
      key: "expected",
      header: "Expected paid",
      render: (i) => (i.status.kind === "paid" ? `Paid ${formatDay(i.status.paidDate, { weekday: false })}` : formatDay(expectedPaidDate(i), { weekday: false })),
    },
    {
      key: "status",
      header: "Status",
      render: (i) => <Badge tone={i.status.kind === "paid" ? "good" : i.status.kind === "draft" ? "warn" : "accent"}>{i.status.kind === "paid" ? "Paid" : i.status.kind === "draft" ? "Draft" : "Sent"}</Badge>,
    },
  ];
  return (
    <Collection
      title="Invoices"
      noun="invoice"
      rows={data.plan.invoices}
      columns={columns}
      rowKey={(i) => i.id}
      rowName={(i) => `${i.client} invoice`}
      empty="Add the invoices you have sent or will send. Runway adds the terms to the issue date to find the day each one is paid."
      onDelete={(i) => commit((c) => removeItem(c, i.id), `Deleted the invoice for ${i.client}.`)}
      renderDialog={(editing, close) => <InvoiceDialog invoice={editing === "new" ? undefined : editing} onClose={close} />}
    />
  );
}

function RecurringTab({ kind }: { kind: "income" | "expense" }) {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const rows: (RecurringIncome | RecurringExpense)[] = kind === "income" ? data.plan.recurringIncome : data.plan.recurringExpenses;
  const columns: Column<RecurringIncome>[] = [
    { key: "label", header: "Name", render: (r) => r.label },
    { key: "amount", header: "Amount", align: "right", render: (r) => formatMoney(r.amount, r.currency) },
    { key: "cadence", header: "Repeats", render: (r) => CADENCE_LABELS[r.cadence] },
    { key: "first", header: kind === "income" ? "First payment" : "First due", render: (r) => formatDay(r.anchorDate, { weekday: false }) },
    { key: "ends", header: "Ends", render: (r) => (r.endDate ? formatDay(r.endDate, { weekday: false }) : "Never") },
  ];
  return (
    <Collection
      title={kind === "income" ? "Recurring income" : "Bills"}
      noun={kind === "income" ? "income" : "bill"}
      plural={kind === "income" ? "recurring income" : undefined}
      rows={rows}
      columns={columns}
      rowKey={(r) => r.id}
      rowName={(r) => r.label}
      empty={kind === "income" ? "Add retainers and other money that arrives on a schedule." : "Add rent and other bills that repeat on a schedule."}
      onDelete={(r) => commit((c) => removeItem(c, r.id), `Deleted ${r.label}.`)}
      renderDialog={(editing, close) => <RecurringDialog kind={kind} item={editing === "new" ? undefined : editing} onClose={close} />}
    />
  );
}

function OneOffsTab() {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const columns: Column<OneOff>[] = [
    { key: "label", header: "Name", render: (o) => o.label },
    { key: "date", header: "Date", render: (o) => formatDay(o.date, { weekday: false }) },
    { key: "direction", header: "Direction", render: (o) => <Badge tone={o.amount > 0 ? "good" : "bad"}>{o.amount > 0 ? "Coming in" : "Going out"}</Badge> },
    { key: "amount", header: "Amount", align: "right", render: (o) => formatMoney(Math.abs(o.amount), o.currency) },
  ];
  return (
    <Collection
      title="One-offs"
      noun="one-off"
      rows={data.plan.oneOffs}
      columns={columns}
      rowKey={(o) => o.id}
      rowName={(o) => o.label}
      empty="Add a purchase, a tax payment or a bonus that happens once."
      onDelete={(o) => commit((c) => removeItem(c, o.id), `Deleted ${o.label}.`)}
      renderDialog={(editing, close) => <OneOffDialog item={editing === "new" ? undefined : editing} onClose={close} />}
    />
  );
}

function BalancesTab() {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const { plan, settings } = data;
  const [editBasics, setEditBasics] = useState(false);

  const balances = plan.startingBalances.map((b) => ({ ...b, id: b.currency }));
  const rates = plan.exchangeRates.map((r, index) => ({ ...r, index }));

  return (
    <>
      <Card title="Floor and balance date" actions={<Button onClick={() => setEditBasics(true)}>Edit</Button>}>
        <dl className="rw-stats">
          <div className="rw-stat">
            <dt>Floor</dt>
            <dd>{formatMoney(plan.floor, plan.baseCurrency)}</dd>
          </div>
          <div className="rw-stat">
            <dt>Base currency</dt>
            <dd>{plan.baseCurrency}</dd>
          </div>
          <div className="rw-stat">
            <dt>Balances are from</dt>
            <dd>{formatDay(plan.balancesAsOf)}</dd>
          </div>
        </dl>
        {editBasics ? <BasicsDialog onClose={() => setEditBasics(false)} /> : null}
      </Card>

      <Collection
        title="Starting balances"
        noun="balance"
        rows={balances}
        columns={[
          { key: "currency", header: "Currency", render: (b) => b.currency },
          { key: "amount", header: "Balance", align: "right", render: (b) => formatMoney(b.amount, b.currency) },
        ]}
        rowKey={(b) => b.id}
        rowName={(b) => `${b.currency} balance`}
        empty="Add what is in each account today. With none, Runway starts from zero."
        onDelete={(b) => commit((c) => removeBalance(c, b.currency), `Deleted the ${b.currency} balance.`)}
        renderDialog={(editing, close) => <BalanceDialog currency={editing === "new" ? undefined : editing.currency} onClose={close} />}
      />

      <Collection
        title="Exchange rates"
        noun="rate"
        rows={rates}
        columns={[
          { key: "pair", header: "Pair", render: (r) => `${r.from} to ${r.to}` },
          { key: "rate", header: "Rate", align: "right", render: (r) => String(r.rate) },
          { key: "asOf", header: "As of", render: (r) => formatDay(r.asOf, { weekday: false }) },
        ]}
        rowKey={(r) => String(r.index)}
        rowName={(r) => `${r.from} to ${r.to} rate`}
        empty="Only needed when an invoice, bill or balance is in a currency other than your base currency."
        onDelete={(r) =>
          commit((c) => ({ ...c, plan: { ...c.plan, exchangeRates: c.plan.exchangeRates.filter((_, i) => i !== r.index) } }), `Deleted the ${r.from} to ${r.to} rate.`)
        }
        renderDialog={(editing, close) => <RateDialog index={editing === "new" ? undefined : editing.index} onClose={close} />}
      />

      <Card title="How the forecast reads your plan">
        <div className="rw-stack">
          <Select
            label="Forecast length"
            value={String(settings.horizonDays)}
            options={HORIZON_CHOICES.map((days) => ({ value: String(days), label: `${days} days` }))}
            onValueChange={(value) => commit((c) => patchSettings(c, { horizonDays: Number(value) }))}
          />
          <Checkbox
            label="Move income that lands on a weekend to Monday"
            checked={settings.shiftWeekendPayments}
            onChange={(checked) => commit((c) => patchSettings(c, { shiftWeekendPayments: checked }))}
          />
          <Checkbox
            label="Count draft invoices as income"
            hint="Drafts are left out unless you turn this on."
            checked={settings.includeDrafts}
            onChange={(checked) => commit((c) => patchSettings(c, { includeDrafts: checked }))}
          />
        </div>
      </Card>
    </>
  );
}

export function PlanScreen() {
  const [tab, setTab] = useState("invoices");
  return (
    <>
      <div className="rw-page-head">
        <h1>Plan</h1>
      </div>
      <Tabs label="Plan sections" tabs={TABS} value={tab} onChange={setTab} />
      <TabPanel id="invoices" value={tab}>
        <InvoicesTab />
      </TabPanel>
      <TabPanel id="income" value={tab}>
        <RecurringTab kind="income" />
      </TabPanel>
      <TabPanel id="bills" value={tab}>
        <RecurringTab kind="expense" />
      </TabPanel>
      <TabPanel id="one-offs" value={tab}>
        <OneOffsTab />
      </TabPanel>
      <TabPanel id="balances" value={tab}>
        <BalancesTab />
      </TabPanel>
    </>
  );
}
