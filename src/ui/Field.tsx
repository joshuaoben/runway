import { useId, type InputHTMLAttributes, type ReactNode } from "react";

export interface ControlAria {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": boolean | undefined;
}

export interface FieldShellProps {
  label: string;
  hint?: string;
  /** Shown only when set; callers decide when an error is due (after the person leaves the field). */
  error?: string | null;
  /** A short confirmation shown under a valid field, for live feedback while typing. */
  ok?: string | null;
  className?: string;
  children: (aria: ControlAria) => ReactNode;
}

/** The label, hint and message frame every control sits in. */
export function FieldShell({ label, hint, error, ok, className, children }: FieldShellProps) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : ok ? `${id}-ok` : null].filter(Boolean).join(" ");
  return (
    <div className={["rw-field", className].filter(Boolean).join(" ")}>
      <label className="rw-field__label" htmlFor={id}>
        {label}
      </label>
      {children({ id, "aria-describedby": describedBy || undefined, "aria-invalid": error ? true : undefined })}
      {hint ? (
        <p className="rw-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="rw-field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : ok ? (
        <p className="rw-field__ok" id={`${id}-ok`}>
          {ok}
        </p>
      ) : null}
    </div>
  );
}

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id"> {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  ok?: string | null;
  /** Strips characters that can never be valid, so they are prevented as the person types. */
  sanitize?: (value: string) => string;
}

export function Field({ label, hint, error, ok, sanitize, value, onValueChange, className, ...rest }: FieldProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} ok={ok} className={className}>
      {(aria) => (
        <input
          {...rest}
          {...aria}
          className="rw-control"
          value={value}
          onChange={(event) => onValueChange(sanitize ? sanitize(event.target.value) : event.target.value)}
        />
      )}
    </FieldShell>
  );
}

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}

export function Checkbox({ label, checked, onChange, hint }: CheckboxProps) {
  const id = useId();
  return (
    <div className="rw-field">
      <div className="rw-check">
        <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
        <label htmlFor={id}>{label}</label>
      </div>
      {hint ? (
        <p className="rw-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
