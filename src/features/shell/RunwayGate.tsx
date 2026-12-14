"use client";

import type { ReactNode } from "react";
import { clearData } from "@/lib/store";
import { Button, EmptyState, Skeleton, UndoBar } from "@/ui";
import { FirstRun } from "@/features/first-run/FirstRun";
import { useRunway } from "@/state/runway-state";
import { ImportButton } from "./DataControls";

/** Shows the right state for the plan: loading, first run, unreadable, or the screen itself. */
export function RunwayGate({ children }: { children: ReactNode }) {
  const { status, loadError, saveError, undo, undoLast, dismissUndo, start } = useRunway();

  if (status === "loading") {
    return (
      <>
        <Skeleton height="8rem" />
        <Skeleton height="16rem" />
      </>
    );
  }

  if (status === "broken") {
    return (
      <EmptyState
        tone="error"
        title="Your saved plan could not be opened"
        actions={
          <>
            <ImportButton variant="primary" />
            <Button
              onClick={() => {
                void clearData().finally(() => start("empty"));
              }}
            >
              Start empty
            </Button>
          </>
        }
      >
        {loadError} Import a file you exported earlier, or start empty. Starting empty replaces the unreadable record.
      </EmptyState>
    );
  }

  if (status === "first-run") return <FirstRun />;

  return (
    <>
      {saveError ? (
        <p className="rw-banner rw-banner--error" role="alert">
          Changes are not being saved: {saveError} Export a file to keep your plan.
        </p>
      ) : null}
      {children}
      {undo ? <UndoBar message={undo.label} onUndo={undoLast} onDismiss={dismissUndo} /> : null}
    </>
  );
}
