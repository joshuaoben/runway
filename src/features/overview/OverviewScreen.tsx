"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { analyse, headline, lowestLine } from "@/lib/analysis";
import { formatDay, formatMoney, plural } from "@/lib/format";
import { patchSettings } from "@/lib/plan-ops";
import { HORIZON_CHOICES } from "@/lib/store";
import { BalanceChart, Button, Card, EmptyState, Select } from "@/ui";
import { InvoiceDialog, OneOffDialog, RecurringDialog } from "@/features/plan/dialogs";
import { useReadyData, useRunway } from "@/state/runway-state";

type Adding = "invoice" | "bill" | "one-off" | null;

export function OverviewScreen() {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const [adding, setAdding] = useState<Adding>(null);
  const { plan, settings } = data;

  const analysis = useMemo(() => analyse(plan, null, today, settings), [plan, today, settings]);
  const empty = plan.invoices.length + plan.recurringIncome.length + plan.recurringExpenses.length + plan.oneOffs.length === 0;

  const actions = (
    <div className="rw-row">
      <Button variant="primary" onClick={() => setAdding("invoice")}>
        Add invoice
      </Button>
      <Button onClick={() => setAdding("bill")}>Add bill</Button>
      <Button onClick={() => setAdding("one-off")}>Add one-off</Button>
    </div>
  );

  const dialogs = (
    <>
      {adding === "invoice" ? <InvoiceDialog onClose={() => setAdding(null)} /> : null}
      {adding === "bill" ? <RecurringDialog kind="expense" onClose={() => setAdding(null)} /> : null}
      {adding === "one-off" ? <OneOffDialog onClose={() => setAdding(null)} /> : null}
    </>
  );

  if (!analysis.ok) {
    return (
      <>
        <EmptyState
          tone="error"
          title="The forecast could not run"
          actions={
            <Link className="rw-button" href="/plan">
              Open the plan
            </Link>
          }
        >
          {analysis.message}
        </EmptyState>
        {dialogs}
      </>
    );
  }

  const { result } = analysis;
  const answer = headline(result);

  return (
    <>
      <Card tone={answer.tone}>
        <h1 className="rw-headline">{answer.text}</h1>
        <p>{lowestLine(result)}</p>
        <dl className="rw-stats">
          <div className="rw-stat">
            <dt>Lowest balance</dt>
            <dd className="rw-num">{formatMoney(result.lowest.balance, result.baseCurrency)}</dd>
          </div>
          <div className="rw-stat">
            <dt>Your floor</dt>
            <dd className="rw-num">{formatMoney(result.floor, result.baseCurrency)}</dd>
          </div>
          <div className="rw-stat">
            <dt>Balance today</dt>
            <dd className="rw-num">{formatMoney(result.openingBalance, result.baseCurrency)}</dd>
          </div>
          {result.runwayDays !== null ? (
            <div className="rw-stat">
              <dt>Days until it drops</dt>
              <dd className="rw-num">{result.runwayDays}</dd>
            </div>
          ) : null}
        </dl>
      </Card>

      {empty ? (
        <EmptyState title="Nothing planned yet" actions={actions}>
          Add an invoice you are waiting on or a bill you owe, and the chart fills in.
        </EmptyState>
      ) : (
        <Card
          title={`Daily balance, ${formatDay(result.from, { weekday: false })} to ${formatDay(result.to, { weekday: false })}`}
          actions={
            <Select
              label="Show"
              value={String(settings.horizonDays)}
              options={HORIZON_CHOICES.map((days) => ({ value: String(days), label: plural(days, "day") }))}
              onValueChange={(value) => commit((c) => patchSettings(c, { horizonDays: Number(value) }))}
            />
          }
        >
          <BalanceChart
            label={`Daily balance for the next ${plural(result.horizonDays, "day")}`}
            series={[{ id: "base", label: "Base plan", kind: "base", points: result.ledger.map((d) => ({ date: d.date, balance: d.closingBalance })) }]}
            floor={result.floor}
            currency={result.baseCurrency}
            ledger={result.ledger}
          />
        </Card>
      )}

      {empty ? null : (
        <div className="rw-row">
          {actions}
          <Link className="rw-button" href="/scenarios">
            See what a late payment does
          </Link>
        </div>
      )}
      {dialogs}
    </>
  );
}
