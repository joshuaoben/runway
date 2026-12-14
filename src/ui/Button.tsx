import type { ButtonHTMLAttributes } from "react";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "default" | "small";
}

export function Button({ variant = "secondary", size = "default", className, type = "button", ...rest }: ButtonProps) {
  const classes = ["rw-button", variant !== "secondary" && `rw-button--${variant}`, size === "small" && "rw-button--small", className]
    .filter(Boolean)
    .join(" ");
  return <button type={type} className={classes} {...rest} />;
}
