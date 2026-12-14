import { FieldShell } from "./Field";

export interface DateInputProps {
  label: string;
  /** `YYYY-MM-DD`, or an empty string when no date is chosen. */
  value: string;
  onValueChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  min?: string;
  disabled?: boolean;
  onBlur?: () => void;
}

export function DateInput({ label, hint, error, value, onValueChange, min, disabled, onBlur }: DateInputProps) {
  return (
    <FieldShell label={label} hint={hint} error={error}>
      {(aria) => (
        <input
          {...aria}
          className="rw-control"
          type="date"
          value={value}
          min={min}
          disabled={disabled}
          onBlur={onBlur}
          onChange={(event) => onValueChange(event.target.value)}
        />
      )}
    </FieldShell>
  );
}
