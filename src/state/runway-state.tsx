"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { CalDate } from "@/lib/forecast";
import { todayLocal } from "@/lib/format";
import { DocumentError, emptyData, loadData, sampleData, saveData, type AppData } from "@/lib/store";

export type RunwayStatus = "loading" | "first-run" | "ready" | "broken";

export interface Undo {
  label: string;
  snapshot: AppData;
}

export interface RunwayState {
  status: RunwayStatus;
  /** Present when status is "ready". */
  data: AppData | null;
  today: CalDate | null;
  /** Why the saved plan could not be read, when status is "broken". */
  loadError: string | null;
  /** Set when the last write to local storage failed; changes stay on screen but are not kept. */
  saveError: string | null;
  undo: Undo | null;
  /** Replaces the data. Pass an undo label to offer taking the change back. */
  commit: (next: AppData | ((current: AppData) => AppData), undoLabel?: string) => void;
  undoLast: () => void;
  dismissUndo: () => void;
  start: (kind: "sample" | "empty") => void;
  /** Replaces everything, used by import and by starting over. */
  replaceAll: (data: AppData) => void;
}

const Context = createContext<RunwayState | null>(null);

export function useRunway(): RunwayState {
  const value = useContext(Context);
  if (!value) throw new Error("useRunway must be used inside RunwayProvider");
  return value;
}

/** Ready data for screens that render only once the plan exists. */
export function useReadyData(): { data: AppData; today: CalDate } {
  const { data, today } = useRunway();
  if (!data || !today) throw new Error("useReadyData needs a loaded plan");
  return { data, today };
}

export function RunwayProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<RunwayStatus>("loading");
  const [data, setData] = useState<AppData | null>(null);
  const [today, setToday] = useState<CalDate | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const dataRef = useRef<AppData | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadData()
      .then((stored) => {
        if (cancelled) return;
        setToday(todayLocal());
        dataRef.current = stored;
        setData(stored);
        setStatus(stored ? "ready" : "first-run");
        loaded.current = true;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setToday(todayLocal());
        setLoadError(
          error instanceof DocumentError
            ? `The saved plan could not be read. ${error.message}`
            : error instanceof Error
              ? error.message
              : "Local storage could not be read.",
        );
        setStatus("broken");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Every change is written as it happens; there is no save step.
  useEffect(() => {
    if (!loaded.current || !data) return;
    let current = true;
    saveData(data).then(
      () => current && setSaveError(null),
      (error: unknown) => current && setSaveError(error instanceof Error ? error.message : "Changes could not be saved."),
    );
    return () => {
      current = false;
    };
  }, [data]);

  const apply = useCallback((next: AppData) => {
    dataRef.current = next;
    loaded.current = true;
    setData(next);
    setStatus("ready");
  }, []);

  const commit = useCallback<RunwayState["commit"]>(
    (next, undoLabel) => {
      const previous = dataRef.current;
      if (!previous) return;
      const value = typeof next === "function" ? next(previous) : next;
      apply(value);
      setUndo(undoLabel ? { label: undoLabel, snapshot: previous } : null);
    },
    [apply],
  );

  const undoLast = useCallback(() => {
    setUndo((current) => {
      if (current) apply(current.snapshot);
      return null;
    });
  }, [apply]);

  const dismissUndo = useCallback(() => setUndo(null), []);

  const start = useCallback(
    (kind: "sample" | "empty") => {
      const now = todayLocal();
      setToday(now);
      apply(kind === "sample" ? sampleData(now) : emptyData(now));
    },
    [apply],
  );

  const replaceAll = useCallback(
    (next: AppData) => {
      setToday(todayLocal());
      apply(next);
      setUndo(null);
      setLoadError(null);
    },
    [apply],
  );

  const value = useMemo<RunwayState>(
    () => ({ status, data, today, loadError, saveError, undo, commit, undoLast, dismissUndo, start, replaceAll }),
    [status, data, today, loadError, saveError, undo, commit, undoLast, dismissUndo, start, replaceAll],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
