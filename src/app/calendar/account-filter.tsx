"use client";

import { useTranslations } from "next-intl";
import { useId, useRef } from "react";

import { Select } from "../../components/select";
import { FormField } from "../form-field";
import { useEarlyChange } from "../use-early-change";

interface AccountFilterProps {
  value: string;
  onChange: (key: string) => void;
  options: readonly { key: string; label: string }[];
}

/** The account of the daily balance, applied as soon as it is chosen. */
export function AccountFilter({ value, onChange, options }: AccountFilterProps) {
  const t = useTranslations("calendar");
  // Not a constant: the other view stays in the document, hidden, with the same field.
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const controlRef = useRef<HTMLDivElement>(null);
  useEarlyChange(
    () => controlRef.current?.querySelector<HTMLOptionElement>("option:checked")?.value,
    value,
    onChange,
  );

  return (
    <div ref={controlRef} className="@min-[640px]:ml-auto @min-[640px]:w-70">
      <FormField id={fieldId} label={t("accountLabel")}>
        <Select
          id={fieldId}
          name="account"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          // A reload must not bring back a choice the address does not hold.
          autoComplete="off"
          aria-describedby={hintId}
        >
          {options.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </FormField>
      <p id={hintId} className="mt-1.5 text-caption text-text-muted">
        {t("accountHint")}
      </p>
    </div>
  );
}
