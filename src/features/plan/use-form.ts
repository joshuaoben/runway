import { useState } from "react";

/**
 * Tracks which fields to show errors on. An error appears once the person has left
 * the field or tried to submit, never on the first keystroke.
 */
export function useForm(errors: Record<string, string | undefined>) {
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  return {
    error: (name: string): string | null => (submitted || touched.has(name) ? (errors[name] ?? null) : null),
    touch: (name: string) => setTouched((previous) => new Set(previous).add(name)),
    valid: Object.values(errors).every((message) => message === undefined),
    /** Marks every field as seen and reports whether the form can be saved. */
    submit: (): boolean => {
      setSubmitted(true);
      return Object.values(errors).every((message) => message === undefined);
    },
  };
}
