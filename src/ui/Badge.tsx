import type { ReactNode } from "react";

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "good" | "bad" | "warn" | "accent"; children: ReactNode }) {
  return <span className={["rw-badge", tone !== "neutral" && `rw-badge--${tone}`].filter(Boolean).join(" ")}>{children}</span>;
}
