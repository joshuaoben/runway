"use client";

import { Button, Card } from "@/ui";
import { ImportButton } from "@/features/shell/DataControls";
import { useRunway } from "@/state/runway-state";

export function FirstRun() {
  const { start } = useRunway();
  return (
    <>
      <div className="rw-page-head">
        <h1>See the day your money runs short</h1>
      </div>
      <p>
        Enter what is coming in and going out. Runway shows the first day your balance drops below your floor, and what a late payment does to it. Everything
        stays on this device.
      </p>
      <div className="rw-grid-2">
        <Card title="Look around with a sample plan">
          <p>A fictional plan with Client A, Client B, a retainer, rent and a laptop purchase. Delete it whenever you like.</p>
          <div>
            <Button variant="primary" onClick={() => start("sample")}>
              Use the sample plan
            </Button>
          </div>
        </Card>
        <Card title="Start with your own numbers">
          <p>Begin empty and add your balance, invoices and bills, or import a file you exported earlier.</p>
          <div className="rw-row">
            <Button onClick={() => start("empty")}>Start empty</Button>
            <ImportButton />
          </div>
        </Card>
      </div>
    </>
  );
}
