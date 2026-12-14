"use client";

import { useMemo, useState } from "react";
import { analyse, compareLine, headline, lowestLine } from "@/lib/analysis";
import { formatMoney } from "@/lib/format";
import { addScenario, describeOverlay, removeOverlay, removeScenario, renameScenario } from "@/lib/plan-ops";
import { BalanceChart, Button, Card, Dialog, EmptyState, Field, Select, Table, type ChartSeries } from "@/ui";
import { useForm } from "@/features/plan/use-form";
import { useReadyData, useRunway } from "@/state/runway-state";
import { OverlayDialog } from "./overlay-dialog";

function NameDialog({ initial, taken, onSave, onClose }: { initial: string; taken: string[]; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const trimmed = name.trim();
  const form = useForm({
    name: trimmed === "" ? "Name this scenario, like Client B pays late." : taken.includes(trimmed) && trimmed !== initial ? "Another scenario already has this name." : undefined,
  });
  const save = () => {
    if (form.submit()) {
      onSave(trimmed);
      onClose();
    }
  };
  return (
    <Dialog
      title={initial ? "Rename scenario" : "New scenario"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            {initial ? "Save name" : "Create scenario"}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label="Name" value={name} onValueChange={setName} onBlur={() => form.touch("name")} error={form.error("name")} autoComplete="off" />
      </form>
    </Dialog>
  );
}

export function ScenariosScreen() {
  const { data, today } = useReadyData();
  const { commit } = useRunway();
  const { plan, scenarios, settings } = data;
  const [chosen, setChosen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"new" | "rename" | "overlay" | null>(null);

  const scenario = scenarios.find((s) => s.name === chosen) ?? scenarios[0] ?? null;
  const base = useMemo(() => analyse(plan, null, today, settings), [plan, today, settings]);
  const other = useMemo(() => (scenario ? analyse(plan, scenario, today, settings) : null), [plan, scenario, today, settings]);

  const names = scenarios.map((s) => s.name);

  const header = (
    <div className="rw-page-head">
      <h1>Scenarios</h1>
      <Button variant={scenario ? "secondary" : "primary"} onClick={() => setDialog("new")}>
        New scenario
      </Button>
    </div>
  );

  if (!scenario) {
    return (
      <>
        {header}
        <EmptyState
          title="No scenarios yet"
          actions={
            <Button variant="primary" onClick={() => setDialog("new")}>
              New scenario
            </Button>
          }
        >
          A scenario changes your plan on paper: a client pays late, a bill grows, a purchase lands. It shows how the day you drop below your floor moves.
        </EmptyState>
        {dialog === "new" ? <NameDialog initial="" taken={names} onSave={(name) => { commit((c) => addScenario(c, { name, overlays: [] })); setChosen(name); }} onClose={() => setDialog(null)} /> : null}
      </>
    );
  }

  const baseResult = base.ok ? base.result : null;
  const otherResult = other?.ok ? other.result : null;
  const series: ChartSeries[] =
    baseResult && otherResult
      ? [
          { id: "base", label: "Base plan", kind: "base", points: baseResult.ledger.map((d) => ({ date: d.date, balance: d.closingBalance })) },
          { id: "scenario", label: scenario.name, kind: "scenario", points: otherResult.ledger.map((d) => ({ date: d.date, balance: d.closingBalance })) },
        ]
      : [];

  const overlayRows = scenario.overlays.map((overlay, index) => ({ overlay, index }));

  return (
    <>
      {header}
      <Card
        title="Changes in this scenario"
        actions={
          <div className="rw-row">
            <Select label="Scenario" value={scenario.name} options={names.map((n) => ({ value: n, label: n }))} onValueChange={setChosen} />
            <Button onClick={() => setDialog("rename")}>Rename</Button>
            <Button
              className="rw-button--danger"
              onClick={() => {
                commit((c) => removeScenario(c, scenario.name), `Deleted the scenario ${scenario.name}.`);
                setChosen(null);
              }}
            >
              Delete scenario
            </Button>
          </div>
        }
      >
        {overlayRows.length === 0 ? (
          <EmptyState
            title="No changes yet"
            actions={
              <Button variant="primary" onClick={() => setDialog("overlay")}>
                Add a change
              </Button>
            }
          >
            Add a change to see how it moves your shortfall date.
          </EmptyState>
        ) : (
          <>
            <Table
              caption="Changes in this scenario"
              columns={[{ key: "what", header: "Change", render: (r) => describeOverlay(plan, r.overlay, formatMoney) }]}
              rows={overlayRows}
              rowKey={(r) => String(r.index)}
              actions={(r) => (
                <Button size="small" variant="ghost" className="rw-button--danger" aria-label={`Remove change: ${describeOverlay(plan, r.overlay, formatMoney)}`} onClick={() => commit((c) => removeOverlay(c, scenario.name, r.index), "Removed a change.")}>
                  Remove
                </Button>
              )}
            />
            <div>
              <Button variant="primary" onClick={() => setDialog("overlay")}>
                Add a change
              </Button>
            </div>
          </>
        )}
      </Card>

      {!base.ok ? (
        <EmptyState tone="error" title="The base plan could not be forecast">
          {base.message}
        </EmptyState>
      ) : other && !other.ok ? (
        <EmptyState tone="error" title="This scenario no longer fits your plan">
          {other.message}. Remove the change that points at it.
        </EmptyState>
      ) : baseResult && otherResult ? (
        <>
          <div className="rw-grid-2">
            <Card title="Base plan" tone={headline(baseResult).tone}>
              <p className="rw-headline">{headline(baseResult).text}</p>
              <p>{lowestLine(baseResult)}</p>
            </Card>
            <Card title={scenario.name} tone={headline(otherResult).tone}>
              <p className="rw-headline">{headline(otherResult).text}</p>
              <p>{lowestLine(otherResult)}</p>
            </Card>
          </div>
          <Card title="Both plans">
            <p>{compareLine(baseResult, otherResult)}</p>
            <BalanceChart
              label={`Daily balance, base plan and ${scenario.name}`}
              series={series}
              floor={baseResult.floor}
              currency={baseResult.baseCurrency}
            />
          </Card>
        </>
      ) : null}

      {dialog === "new" ? (
        <NameDialog
          initial=""
          taken={names}
          onSave={(name) => {
            commit((c) => addScenario(c, { name, overlays: [] }));
            setChosen(name);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "rename" ? (
        <NameDialog
          initial={scenario.name}
          taken={names}
          onSave={(name) => {
            commit((c) => renameScenario(c, scenario.name, name));
            setChosen(name);
          }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "overlay" ? <OverlayDialog scenarioName={scenario.name} onClose={() => setDialog(null)} /> : null}
    </>
  );
}
