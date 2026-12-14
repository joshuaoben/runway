"use client";

import { useRef, useState } from "react";
import { DocumentError, parseDocument, serialise } from "@/lib/store";
import { Button, Dialog } from "@/ui";
import { useRunway } from "@/state/runway-state";

/** Downloads text as a file through a temporary link. */
function download(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Picks a JSON file, validates it, and replaces the plan only when the whole file is valid. */
export function ImportButton({ variant = "secondary" }: { variant?: "secondary" | "primary" | "ghost" }) {
  const { data, commit, replaceAll } = useRunway();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseDocument(await file.text());
      if (data) commit(parsed, "Imported the file. Your previous plan is replaced.");
      else replaceAll(parsed);
    } catch (error) {
      setProblem(error instanceof DocumentError ? error.message : "The file could not be read.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <Button variant={variant} onClick={() => input.current?.click()}>
        Import file
      </Button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="rw-visually-hidden"
        tabIndex={-1}
        aria-label="Plan file to import"
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      {problem ? (
        <Dialog
          title="That file was not imported"
          onClose={() => setProblem(null)}
          footer={
            <Button variant="primary" onClick={() => setProblem(null)}>
              Close
            </Button>
          }
        >
          <p role="alert">{problem}</p>
          <p className="rw-muted">Your current plan is unchanged.</p>
        </Dialog>
      ) : null}
    </>
  );
}

export function ExportButton() {
  const { data, today } = useRunway();
  if (!data) return null;
  return <Button onClick={() => download(serialise(data), `runway-plan-${today ?? "export"}.json`)}>Export file</Button>;
}
