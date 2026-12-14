import type { ReactNode } from "react";

export interface CardProps {
  title?: string;
  /** Controls placed at the end of the card header. */
  actions?: ReactNode;
  tone?: "neutral" | "good" | "bad";
  children: ReactNode;
  className?: string;
}

export function Card({ title, actions, tone = "neutral", children, className }: CardProps) {
  const classes = ["rw-card", tone !== "neutral" && `rw-card--tone-${tone}`, className].filter(Boolean).join(" ");
  return (
    <section className={classes}>
      {title || actions ? (
        <div className="rw-card__head">
          {title ? <h2>{title}</h2> : <span />}
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}
