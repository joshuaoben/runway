import type { SelectHTMLAttributes } from "react";
import { FieldShell } from "./Field";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value" | "id"> {
  label: string;
  value: string;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  /** A first, empty choice such as "Choose an invoice". */
  placeholder?: string;
  hint?: string;
  error?: string | null;
}

export function Select({ label, hint, error, value, options, onValueChange, placeholder, className, ...rest }: SelectProps) {
  return (
    <FieldShell label={label} hint={hint} error={error} className={className}>
      {(aria) => (
        <select {...rest} {...aria} className="rw-control" value={value} onChange={(event) => onValueChange(event.target.value)}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}
