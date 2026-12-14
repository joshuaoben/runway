import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  actions?: ReactNode;
  tone?: "empty" | "error";
}

/** The designed answer for a list with nothing in it and for a screen that failed. */
export function EmptyState({ title, children, actions, tone = "empty" }: EmptyStateProps) {
  return (
    <div className={["rw-empty", tone === "error" && "rw-empty--error"].filter(Boolean).join(" ")} role={tone === "error" ? "alert" : undefined}>
      <h2>{title}</h2>
      {children ? <p>{children}</p> : null}
      {actions ? <div className="rw-empty__actions">{actions}</div> : null}
    </div>
  );
}
