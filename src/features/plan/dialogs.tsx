"use client";

import { useState } from "react";
import {
  addDays,
  isValidDate,
  SUPPORTED_CURRENCIES,
  type Cadence,
  type CalDate,
  type ExchangeRate,
  type Invoice,
  type InvoiceStatus,
  type OneOff,
  type RecurringExpense,
  type RecurringIncome,
} from "@/lib/forecast";
import { formatDay, formatMoney, sanitizeAmountText } from "@/lib/format";
import { patchPlan, upsertBalance, upsertExpense, upsertIncome, upsertInvoice, upsertOneOff } from "@/lib/plan-ops";
import { makeId } from "@/lib/store";
import { Button, DateInput, Dialog, Field, MoneyInput, Select } from "@/ui";
import { useReadyData, useRunway } from "@/state/runway-state";
import { useForm } from "./use-form";

const CURRENCY_OPTIONS = SUPPORTED_CURRENCIES.map((code) => ({ value: code, label: code }));

export const CADENCE_LABELS: Record<Cadence, string> = {
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  monthly: "Every month",
  quarterly: "Every 3 months",
  yearly: "Every year",
};

const CADENCE_OPTIONS = (Object.keys(CADENCE_LABELS) as Cadence[]).map((value) => ({ value, label: CADENCE_LABELS[value] }));

function FormFoot({ onClose, onSave, saveLabel }: { onClose: () => void; onSave: () => void; saveLabel: string }) {
  return (
    <>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={onSave}>
        {saveLabel}
      </Button>
    </>
  );
}

/** Saves on Enter inside a text field, so a form feels the same by keyboard as by pointer. */
function Form({ onSubmit, children }: { onSubmit: () => void; children: React.ReactNode }) {
  return (
    <form
      className="rw-form-grid"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

const amountError = (amount: number | null, allowZero = false): string | undefined =>
  amount === null ? "Enter an amount, like 1200.00." : !allowZero && amount <= 0 ? "Enter an amount above zero." : undefined;

const dateError = (value: string, what: string): string | undefined =>
  value === "" ? `Choose ${what}.` : !isValidDate(value) ? "Enter a real date." : undefined;

/* Invoices */

export function InvoiceDialog({ invoice, onClose }: { invoice?: Invoice; onClose: () => void }) {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const [client, setClient] = useState(invoice?.client ?? "");
  const [amount, setAmount] = useState<number | null>(invoice?.amount ?? null);
  const [currency, setCurrency] = useState(invoice?.currency ?? data.plan.baseCurrency);
  const [issueDate, setIssueDate] = useState<string>(invoice?.issueDate ?? today);
  const [terms, setTerms] = useState(String(invoice?.termsDays ?? 30));
  const [override, setOverride] = useState<string>(invoice?.expectedPaidDate ?? "");
  const [status, setStatus] = useState<InvoiceStatus["kind"]>(invoice?.status.kind ?? "sent");
  const [paidDate, setPaidDate] = useState<string>(invoice?.status.kind === "paid" ? invoice.status.paidDate : today);

  const termsDays = terms === "" ? null : Number(terms);
  const errors = {
    client: client.trim() === "" ? "Enter who owes this money." : undefined,
    amount: amountError(amount),
    issueDate: dateError(issueDate, "an issue date"),
    terms: termsDays === null || termsDays > 365 ? "Enter terms as whole days from 0 to 365, like 30." : undefined,
    override: override !== "" && !isValidDate(override) ? "Enter a real date." : undefined,
    paidDate: status === "paid" ? dateError(paidDate, "the date it was paid") : undefined,
  };
  const form = useForm(errors);

  const preview =
    errors.issueDate === undefined && termsDays !== null && termsDays <= 365
      ? formatDay(override !== "" && isValidDate(override) ? override : addDays(issueDate, termsDays))
      : null;

  const save = () => {
    if (!form.submit() || amount === null || termsDays === null) return;
    const next: Invoice = {
      id: invoice?.id ?? makeId("inv"),
      client: client.trim(),
      amount,
      currency,
      issueDate,
      termsDays,
      ...(override !== "" ? { expectedPaidDate: override } : {}),
      status: status === "paid" ? { kind: "paid", paidDate } : { kind: status },
    };
    commit((current) => upsertInvoice(current, next));
    onClose();
  };

  return (
    <Dialog title={invoice ? "Edit invoice" : "Add invoice"} onClose={onClose} footer={<FormFoot onClose={onClose} onSave={save} saveLabel={invoice ? "Save invoice" : "Add invoice"} />}>
      <Form onSubmit={save}>
        <Field label="Client" value={client} onValueChange={setClient} onBlur={() => form.touch("client")} error={form.error("client")} autoComplete="off" />
        <MoneyInput
          label="Amount"
          amount={amount}
          currency={currency}
          onChange={(nextAmount, nextCurrency) => {
            setAmount(nextAmount);
            setCurrency(nextCurrency);
          }}
          onBlur={() => form.touch("amount")}
          error={form.error("amount")}
          ok={amount !== null && amount > 0 ? formatMoney(amount, currency) : null}
        />
        <div className="rw-form-grid rw-form-grid--2">
          <DateInput label="Issue date" value={issueDate} onValueChange={setIssueDate} onBlur={() => form.touch("issueDate")} error={form.error("issueDate")} />
          <Field
            label="Terms in days"
            value={terms}
            inputMode="numeric"
            sanitize={(value) => value.replace(/\D/g, "").slice(0, 3)}
            onValueChange={setTerms}
            onBlur={() => form.touch("terms")}
            error={form.error("terms")}
            ok={preview ? `Expected paid ${preview}` : null}
          />
        </div>
        <DateInput
          label="Expected paid date"
          hint="Leave empty to use the issue date plus terms."
          value={override}
          onValueChange={setOverride}
          onBlur={() => form.touch("override")}
          error={form.error("override")}
        />
        <div className="rw-form-grid rw-form-grid--2">
          <Select
            label="Status"
            value={status}
            onValueChange={(value) => setStatus(value as InvoiceStatus["kind"])}
            options={[
              { value: "draft", label: "Draft, not sent" },
              { value: "sent", label: "Sent, waiting" },
              { value: "paid", label: "Paid" },
            ]}
          />
          {status === "paid" ? (
            <DateInput label="Paid on" value={paidDate} onValueChange={setPaidDate} onBlur={() => form.touch("paidDate")} error={form.error("paidDate")} />
          ) : null}
        </div>
      </Form>
    </Dialog>
  );
}

/* Recurring income and bills */

type Recurring = RecurringIncome | RecurringExpense;

export function RecurringDialog({ kind, item, onClose }: { kind: "income" | "expense"; item?: Recurring; onClose: () => void }) {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const noun = kind === "income" ? "recurring income" : "bill";
  const [label, setLabel] = useState(item?.label ?? "");
  const [amount, setAmount] = useState<number | null>(item?.amount ?? null);
  const [currency, setCurrency] = useState(item?.currency ?? data.plan.baseCurrency);
  const [cadence, setCadence] = useState<Cadence>(item?.cadence ?? "monthly");
  const [anchorDate, setAnchorDate] = useState<string>(item?.anchorDate ?? today);
  const [endDate, setEndDate] = useState<string>(item?.endDate ?? "");

  const errors = {
    label: label.trim() === "" ? `Name this ${noun}.` : undefined,
    amount: amountError(amount),
    anchorDate: dateError(anchorDate, kind === "income" ? "the first payment date" : "the first due date"),
    endDate:
      endDate === ""
        ? undefined
        : !isValidDate(endDate)
          ? "Enter a real date."
          : isValidDate(anchorDate) && endDate < anchorDate
            ? "Choose an end date on or after the first date."
            : undefined,
  };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit() || amount === null) return;
    const next: Recurring = {
      id: item?.id ?? makeId(kind === "income" ? "inc" : "exp"),
      label: label.trim(),
      amount,
      currency,
      cadence,
      anchorDate,
      ...(endDate !== "" ? { endDate } : {}),
    };
    commit((current) => (kind === "income" ? upsertIncome(current, next) : upsertExpense(current, next)));
    onClose();
  };

  return (
    <Dialog
      title={`${item ? "Edit" : "Add"} ${noun}`}
      onClose={onClose}
      footer={<FormFoot onClose={onClose} onSave={save} saveLabel={item ? "Save" : kind === "income" ? "Add income" : "Add bill"} />}
    >
      <Form onSubmit={save}>
        <Field label="Name" value={label} onValueChange={setLabel} onBlur={() => form.touch("label")} error={form.error("label")} autoComplete="off" />
        <MoneyInput
          label="Amount"
          amount={amount}
          currency={currency}
          onChange={(nextAmount, nextCurrency) => {
            setAmount(nextAmount);
            setCurrency(nextCurrency);
          }}
          onBlur={() => form.touch("amount")}
          error={form.error("amount")}
          ok={amount !== null && amount > 0 ? formatMoney(amount, currency) : null}
        />
        <Select label="Repeats" value={cadence} options={CADENCE_OPTIONS} onValueChange={(value) => setCadence(value as Cadence)} />
        <div className="rw-form-grid rw-form-grid--2">
          <DateInput label={kind === "income" ? "First payment" : "First due date"} value={anchorDate} onValueChange={setAnchorDate} onBlur={() => form.touch("anchorDate")} error={form.error("anchorDate")} />
          <DateInput label="Ends on" hint="Leave empty to repeat for good." value={endDate} onValueChange={setEndDate} onBlur={() => form.touch("endDate")} error={form.error("endDate")} />
        </div>
      </Form>
    </Dialog>
  );
}

/* One-offs */

export function OneOffDialog({ item, onClose }: { item?: OneOff; onClose: () => void }) {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const [label, setLabel] = useState(item?.label ?? "");
  const [direction, setDirection] = useState<"in" | "out">(item && item.amount > 0 ? "in" : "out");
  const [amount, setAmount] = useState<number | null>(item ? Math.abs(item.amount) : null);
  const [currency, setCurrency] = useState(item?.currency ?? data.plan.baseCurrency);
  const [date, setDate] = useState<string>(item?.date ?? today);

  const errors = { label: label.trim() === "" ? "Name this one-off." : undefined, amount: amountError(amount), date: dateError(date, "a date") };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit() || amount === null) return;
    const next: OneOff = { id: item?.id ?? makeId("one"), label: label.trim(), amount: direction === "in" ? amount : -amount, currency, date };
    commit((current) => upsertOneOff(current, next));
    onClose();
  };

  return (
    <Dialog title={item ? "Edit one-off" : "Add one-off"} onClose={onClose} footer={<FormFoot onClose={onClose} onSave={save} saveLabel={item ? "Save one-off" : "Add one-off"} />}>
      <Form onSubmit={save}>
        <Field label="Name" value={label} onValueChange={setLabel} onBlur={() => form.touch("label")} error={form.error("label")} autoComplete="off" />
        <Select
          label="Money is"
          value={direction}
          onValueChange={(value) => setDirection(value as "in" | "out")}
          options={[
            { value: "out", label: "Going out" },
            { value: "in", label: "Coming in" },
          ]}
        />
        <MoneyInput
          label="Amount"
          amount={amount}
          currency={currency}
          onChange={(nextAmount, nextCurrency) => {
            setAmount(nextAmount);
            setCurrency(nextCurrency);
          }}
          onBlur={() => form.touch("amount")}
          error={form.error("amount")}
          ok={amount !== null && amount > 0 ? formatMoney(amount, currency) : null}
        />
        <DateInput label="Date" value={date} onValueChange={setDate} onBlur={() => form.touch("date")} error={form.error("date")} />
      </Form>
    </Dialog>
  );
}

/* Balances, floor and rates */

export function BasicsDialog({ onClose }: { onClose: () => void }) {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const { plan } = data;
  const [baseCurrency, setBaseCurrency] = useState(plan.baseCurrency);
  const [floor, setFloor] = useState<number | null>(plan.floor);
  const [asOf, setAsOf] = useState<string>(plan.balancesAsOf);

  const errors = { floor: amountError(floor, true), asOf: dateError(asOf, "the date your balances are from") };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit() || floor === null) return;
    commit((current) => patchPlan(current, { baseCurrency, floor, balancesAsOf: asOf }));
    onClose();
  };

  return (
    <Dialog title="Edit floor and balance date" onClose={onClose} footer={<FormFoot onClose={onClose} onSave={save} saveLabel="Save" />}>
      <Form onSubmit={save}>
        <Select label="Base currency" hint="Every figure is shown in this currency." value={baseCurrency} options={CURRENCY_OPTIONS} onValueChange={setBaseCurrency} />
        <MoneyInput
          label="Floor"
          hint="The lowest balance you are comfortable with."
          amount={floor}
          currency={baseCurrency}
          lockCurrency
          allowNegative
          onChange={(amount) => setFloor(amount)}
          onBlur={() => form.touch("floor")}
          error={form.error("floor")}
        />
        <DateInput label="Balances are from" hint="The end of this day. Anything dated on or before it is already in your balances." value={asOf} onValueChange={setAsOf} onBlur={() => form.touch("asOf")} error={form.error("asOf")} />
      </Form>
    </Dialog>
  );
}

export function BalanceDialog({ currency: existing, onClose }: { currency?: string; onClose: () => void }) {
  const { data } = useReadyData();
  const { commit } = useRunway();
  const current = data.plan.startingBalances.find((b) => b.currency === existing);
  const [amount, setAmount] = useState<number | null>(current?.amount ?? null);
  const [currency, setCurrency] = useState(existing ?? data.plan.baseCurrency);

  const taken = data.plan.startingBalances.some((b) => b.currency === currency && b.currency !== existing);
  const errors = { amount: amountError(amount, true), currency: taken ? `You already have a ${currency} balance. Edit that row instead.` : undefined };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit() || amount === null) return;
    commit((state) => upsertBalance(state, currency, amount, existing));
    onClose();
  };

  return (
    <Dialog title={existing ? "Edit balance" : "Add balance"} onClose={onClose} footer={<FormFoot onClose={onClose} onSave={save} saveLabel={existing ? "Save balance" : "Add balance"} />}>
      <Form onSubmit={save}>
        <MoneyInput
          label="Balance"
          amount={amount}
          currency={currency}
          allowNegative
          onChange={(nextAmount, nextCurrency) => {
            setAmount(nextAmount);
            setCurrency(nextCurrency);
          }}
          onBlur={() => form.touch("amount")}
          error={form.error("amount") ?? (taken ? errors.currency : null)}
        />
      </Form>
    </Dialog>
  );
}

export function RateDialog({ index, onClose }: { index?: number; onClose: () => void }) {
  const { data, today } = useReadyData();
  const rate: ExchangeRate | undefined = index === undefined ? undefined : data.plan.exchangeRates[index];
  const { commit } = useRunway();
  const [from, setFrom] = useState(rate?.from ?? SUPPORTED_CURRENCIES.find((c) => c !== data.plan.baseCurrency) ?? "USD");
  const [to, setTo] = useState(rate?.to ?? data.plan.baseCurrency);
  const [text, setText] = useState(rate ? String(rate.rate) : "");
  const [asOf, setAsOf] = useState<CalDate>(rate?.asOf ?? today);

  const value = text === "" || text === "." ? null : Number(text);
  const errors = {
    to: from === to ? "Choose two different currencies." : undefined,
    rate: value === null || !(value > 0) ? "Enter a rate above zero, like 1.36." : undefined,
    asOf: dateError(asOf, "the date of this rate"),
  };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit() || value === null) return;
    const next: ExchangeRate = { from, to, rate: value, asOf };
    commit((state) =>
      patchPlan(state, {
        exchangeRates:
          index === undefined ? [...state.plan.exchangeRates, next] : state.plan.exchangeRates.map((r, i) => (i === index ? next : r)),
      }),
    );
    onClose();
  };

  return (
    <Dialog title={rate ? "Edit exchange rate" : "Add exchange rate"} onClose={onClose} footer={<FormFoot onClose={onClose} onSave={save} saveLabel={rate ? "Save rate" : "Add rate"} />}>
      <Form onSubmit={save}>
        <div className="rw-form-grid rw-form-grid--2">
          <Select label="From" value={from} options={CURRENCY_OPTIONS} onValueChange={setFrom} />
          <Select label="To" value={to} options={CURRENCY_OPTIONS} onValueChange={setTo} onBlur={() => form.touch("to")} error={form.error("to")} />
        </div>
        <Field
          label={`Rate: 1 ${from} equals`}
          value={text}
          inputMode="decimal"
          sanitize={(v) => sanitizeAmountText(v, "CAD", false).replace(/(\.\d{6})\d+/, "$1")}
          onValueChange={setText}
          onBlur={() => form.touch("rate")}
          error={form.error("rate")}
          ok={value !== null && value > 0 ? `1 ${from} = ${value} ${to}` : null}
        />
        <DateInput label="Rate as of" value={asOf} onValueChange={setAsOf} onBlur={() => form.touch("asOf")} error={form.error("asOf")} />
      </Form>
    </Dialog>
  );
}
