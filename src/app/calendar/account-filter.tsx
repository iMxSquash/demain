"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useId, useOptimistic, useRef } from "react";

import { Select } from "../../components/select";
import { FormField } from "../form-field";
import { viewHref, type CalendarView } from "./lines/calendar-lines-params";

interface AccountFilterProps {
  view: CalendarView;
  month: string;
  selectedKey: string;
  options: readonly { key: string; label: string }[];
}

/** The account of the daily balance, applied as soon as it is chosen. */
export function AccountFilter({ view, month, selectedKey, options }: AccountFilterProps) {
  const t = useTranslations("calendar");
  const router = useRouter();
  // Not a constant: the other view stays in the document, hidden, with the same field.
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const controlRef = useRef<HTMLDivElement>(null);
  // The choice shows at once, and the page follows when the server has read the month.
  const [shownKey, setShownKey] = useOptimistic(selectedKey);

  function apply(account: string) {
    startTransition(() => {
      setShownKey(account);
      router.replace(viewHref(view, month, account), { scroll: false });
    });
  }

  const applyEarlyChoice = useEffectEvent(() => {
    const early = controlRef.current?.querySelector<HTMLOptionElement>("option:checked")?.value;
    if (early !== undefined && early !== selectedKey) apply(early);
  });
  // React keeps a choice made before hydration, without a change event: it is applied here.
  useEffect(() => applyEarlyChoice(), []);

  return (
    <div ref={controlRef} className="@min-[640px]:ml-auto @min-[640px]:w-70">
      <FormField id={fieldId} label={t("accountLabel")}>
        <Select
          id={fieldId}
          name="account"
          value={shownKey}
          onChange={(event) => apply(event.target.value)}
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
