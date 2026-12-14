"use client";

import { useMemo, useState } from "react";
import { addDays, scheduledDates, type CalDate, type Overlay, type Plan } from "@/lib/forecast";
import { forecastStart } from "@/lib/analysis";
import { formatDay, formatMoney } from "@/lib/format";
import { addOverlay } from "@/lib/plan-ops";
import { makeId } from "@/lib/store";
import { Button, DateInput, Dialog, Field, MoneyInput, Select } from "@/ui";
import { useForm } from "@/features/plan/use-form";
import { useReadyData, useRunway } from "@/state/runway-state";

type Kind = "delayInvoice" | "markUnpaid" | "changeAmount" | "skipOccurrence" | "addOneOff";

const KINDS: { value: Kind; label: string }[] = [
  { value: "delayInvoice", label: "A client pays late or early" },
  { value: "markUnpaid", label: "A client never pays" },
  { value: "changeAmount", label: "An amount changes" },
  { value: "skipOccurrence", label: "One occurrence is skipped" },
  { value: "addOneOff", label: "A one-off is added" },
];

interface Item {
  id: string;
  name: string;
  currency: string;
  signed: boolean;
}

function allItems(plan: Plan): Item[] {
  return [
    ...plan.invoices.map((i) => ({ id: i.id, name: `${i.client} invoice`, currency: i.currency, signed: false })),
    ...plan.recurringIncome.map((i) => ({ id: i.id, name: i.label, currency: i.currency, signed: false })),
    ...plan.recurringExpenses.map((i) => ({ id: i.id, name: i.label, currency: i.currency, signed: false })),
    ...plan.oneOffs.map((i) => ({ id: i.id, name: i.label, currency: i.currency, signed: true })),
  ];
}

/** Dates a recurring item or one-off still occurs on inside the forecast window. */
function upcomingOccurrences(plan: Plan, id: string, from: CalDate, to: CalDate): CalDate[] {
  const recurring = [...plan.recurringIncome, ...plan.recurringExpenses].find((x) => x.id === id);
  if (recurring) return scheduledDates(recurring, to).filter((d) => d >= from);
  const oneOff = plan.oneOffs.find((x) => x.id === id);
  return oneOff && oneOff.date >= from && oneOff.date <= to ? [oneOff.date] : [];
}

export function OverlayDialog({ scenarioName, onClose }: { scenarioName: string; onClose: () => void }) {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const { plan, settings } = data;
  const start = forecastStart(plan, today);
  const end = addDays(start, settings.horizonDays - 1);

  const [kind, setKind] = useState<Kind>("delayInvoice");
  const [invoiceId, setInvoiceId] = useState("");
  const [days, setDays] = useState("30");
  const [itemId, setItemId] = useState("");
  const [amount, setAmount] = useState<number | null>(null);
  const [skipDate, setSkipDate] = useState("");
  const [label, setLabel] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("out");
  const [oneOffAmount, setOneOffAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState(plan.baseCurrency);
  const [date, setDate] = useState<string>(start);

  const unpaid = plan.invoices.filter((i) => i.status.kind !== "paid");
  const items = useMemo(() => allItems(plan), [plan]);
  const skippable = items.filter((i) => plan.recurringIncome.some((r) => r.id === i.id) || plan.recurringExpenses.some((r) => r.id === i.id) || plan.oneOffs.some((o) => o.id === i.id));
  const target = items.find((i) => i.id === itemId);
  const occurrences = kind === "skipOccurrence" && itemId ? upcomingOccurrences(plan, itemId, start, end) : [];

  const daysValue = days === "" || days === "-" ? null : Number(days);
  const errors: Record<string, string | undefined> = {
    invoice: (kind === "delayInvoice" || kind === "markUnpaid") && invoiceId === "" ? "Choose an invoice." : undefined,
    days: kind === "delayInvoice" && (daysValue === null || !Number.isInteger(daysValue) || daysValue === 0) ? "Enter whole days, like 30 for a month late or -7 for a week early." : undefined,
    item: (kind === "changeAmount" || kind === "skipOccurrence") && itemId === "" ? "Choose an item." : undefined,
    amount: kind === "changeAmount" && amount === null ? "Enter the new amount." : undefined,
    skipDate: kind === "skipOccurrence" && itemId !== "" && skipDate === "" ? (occurrences.length === 0 ? "This item has no occurrence in the forecast period." : "Choose the occurrence to skip.") : undefined,
    label: kind === "addOneOff" && label.trim() === "" ? "Name this one-off." : undefined,
    oneOffAmount: kind === "addOneOff" && (oneOffAmount === null || oneOffAmount <= 0) ? "Enter an amount above zero." : undefined,
    date: kind === "addOneOff" && date === "" ? "Choose a date." : undefined,
  };
  const form = useForm(errors);

  const save = () => {
    if (!form.submit()) return;
    let overlay: Overlay;
    switch (kind) {
      case "delayInvoice":
        overlay = { type: "delayInvoice", invoiceId, days: daysValue as number };
        break;
      case "markUnpaid":
        overlay = { type: "markUnpaid", invoiceId };
        break;
      case "changeAmount":
        overlay = { type: "changeAmount", itemId, amount: amount as number };
        break;
      case "skipOccurrence":
        overlay = { type: "skipOccurrence", itemId, date: skipDate };
        break;
      case "addOneOff":
        overlay = { type: "addOneOff", oneOff: { id: makeId("one"), label: label.trim(), amount: direction === "in" ? (oneOffAmount as number) : -(oneOffAmount as number), currency, date } };
        break;
    }
    commit((current) => addOverlay(current, scenarioName, overlay));
    onClose();
  };

  const invoiceOptions = unpaid.map((i) => ({ value: i.id, label: `${i.client}, ${formatMoney(i.amount, i.currency)}` }));

  return (
    <Dialog
      title="Add a change"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Add change
          </Button>
        </>
      }
    >
      <form
        className="rw-form-grid"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Select label="What changes" value={kind} options={KINDS} onValueChange={(value) => setKind(value as Kind)} />

        {kind === "delayInvoice" || kind === "markUnpaid" ? (
          <Select label="Invoice" value={invoiceId} placeholder="Choose an invoice" options={invoiceOptions} onValueChange={setInvoiceId} onBlur={() => form.touch("invoice")} error={form.error("invoice")} />
        ) : null}

        {kind === "delayInvoice" ? (
          <Field
            label="Days later (negative for earlier)"
            value={days}
            inputMode="numeric"
            sanitize={(v) => v.replace(/[^0-9-]/g, "").replace(/(?!^)-/g, "").slice(0, 4)}
            onValueChange={setDays}
            onBlur={() => form.touch("days")}
            error={form.error("days")}
          />
        ) : null}

        {kind === "changeAmount" || kind === "skipOccurrence" ? (
          <Select
            label="Item"
            value={itemId}
            placeholder="Choose an item"
            options={(kind === "changeAmount" ? items : skippable).map((i) => ({ value: i.id, label: i.name }))}
            onValueChange={(value) => {
              setItemId(value);
              setSkipDate("");
              setAmount(null);
            }}
            onBlur={() => form.touch("item")}
            error={form.error("item")}
          />
        ) : null}

        {kind === "changeAmount" && target ? (
          <MoneyInput
            label={target.signed ? "New amount (negative for money going out)" : "New amount"}
            amount={amount}
            currency={target.currency}
            lockCurrency
            allowNegative={target.signed}
            onChange={(next) => setAmount(next)}
            onBlur={() => form.touch("amount")}
            error={form.error("amount")}
          />
        ) : null}

        {kind === "skipOccurrence" && itemId ? (
          <Select
            label="Occurrence"
            value={skipDate}
            placeholder="Choose a date"
            options={occurrences.map((d) => ({ value: d, label: formatDay(d) }))}
            onValueChange={setSkipDate}
            onBlur={() => form.touch("skipDate")}
            error={form.error("skipDate")}
          />
        ) : null}

        {kind === "addOneOff" ? (
          <>
            <Field label="Name" value={label} onValueChange={setLabel} onBlur={() => form.touch("label")} error={form.error("label")} autoComplete="off" />
            <Select
              label="Money is"
              value={direction}
              options={[
                { value: "out", label: "Going out" },
                { value: "in", label: "Coming in" },
              ]}
              onValueChange={(value) => setDirection(value as "in" | "out")}
            />
            <MoneyInput
              label="Amount"
              amount={oneOffAmount}
              currency={currency}
              onChange={(next, nextCurrency) => {
                setOneOffAmount(next);
                setCurrency(nextCurrency);
              }}
              onBlur={() => form.touch("oneOffAmount")}
              error={form.error("oneOffAmount")}
            />
            <DateInput label="Date" value={date} onValueChange={setDate} onBlur={() => form.touch("date")} error={form.error("date")} />
          </>
        ) : null}
      </form>
    </Dialog>
  );
}
