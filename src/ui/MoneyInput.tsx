import { useState } from "react";
import { SUPPORTED_CURRENCIES, type CurrencyCode } from "@/lib/forecast";
import { minorToText, sanitizeAmountText, textToMinor } from "@/lib/format";
import { FieldShell } from "./Field";

export interface MoneyInputProps {
  label: string;
  /** Amount in minor units, or null while the field is empty or incomplete. */
  amount: number | null;
  currency: CurrencyCode;
  onChange: (amount: number | null, currency: CurrencyCode) => void;
  allowNegative?: boolean;
  /** Fixes the currency when it comes from the item being changed. */
  lockCurrency?: boolean;
  currencies?: readonly CurrencyCode[];
  hint?: string;
  error?: string | null;
  ok?: string | null;
  onBlur?: () => void;
}

/** An amount typed as plain decimals, kept as minor units, beside a currency select. */
export function MoneyInput({
  label,
  amount,
  currency,
  onChange,
  allowNegative = false,
  lockCurrency = false,
  currencies = SUPPORTED_CURRENCIES,
  hint,
  error,
  ok,
  onBlur,
}: MoneyInputProps) {
  const [text, setText] = useState(amount === null ? "" : minorToText(amount, currency));

  // When the amount changes from outside (a dialog opens on another row, undo), the text follows it.
  if (textToMinor(text, currency) !== amount) setText(amount === null ? "" : minorToText(amount, currency));

  return (
    <FieldShell label={label} hint={hint} error={error} ok={ok}>
      {(aria) => (
        <div className="rw-money">
          <input
            {...aria}
            className="rw-control rw-num"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onBlur={onBlur}
            onChange={(event) => {
              const next = sanitizeAmountText(event.target.value, currency, allowNegative);
              setText(next);
              onChange(textToMinor(next, currency), currency);
            }}
          />
          <select
            className="rw-control"
            aria-label={`${label} currency`}
            value={currency}
            disabled={lockCurrency}
            onChange={(event) => {
              const nextCurrency = event.target.value;
              const next = sanitizeAmountText(text, nextCurrency, allowNegative);
              setText(next);
              onChange(textToMinor(next, nextCurrency), nextCurrency);
            }}
          >
            {currencies.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      )}
    </FieldShell>
  );
}
