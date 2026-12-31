"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";

import { Button } from "../../components/button";
import { Select } from "../../components/select";
import { FormField } from "../form-field";

const ACCOUNT_FIELD_ID = "calendar-account";
const ACCOUNT_HINT_ID = `${ACCOUNT_FIELD_ID}-hint`;

interface AccountFilterProps {
  /** The page of the current view, which takes `month` and `account`. */
  action: string;
  month: string;
  selectedKey: string;
  options: readonly { key: string; label: string }[];
}

/**
 * The account of the daily balance, applied as soon as it is chosen. It is still a GET form, so it
 * works without JavaScript, with a button then.
 */
export function AccountFilter({ action, month, selectedKey, options }: AccountFilterProps) {
  const t = useTranslations("calendar");
  const router = useRouter();
  // The choice shows at once, and the page follows when the server has read the month.
  const [shownKey, setShownKey] = useOptimistic(selectedKey);

  function apply(account: string) {
    startTransition(() => {
      setShownKey(account);
      router.replace(`${action}?${new URLSearchParams({ month, account })}`, { scroll: false });
    });
  }

  return (
    <form method="get" action={action} className="flex flex-col gap-3 @min-[640px]:ml-auto">
      <input type="hidden" name="month" value={month} />
      <div className="@min-[640px]:w-70">
        <FormField id={ACCOUNT_FIELD_ID} label={t("accountLabel")}>
          <Select
            id={ACCOUNT_FIELD_ID}
            name="account"
            value={shownKey}
            onChange={(event) => apply(event.target.value)}
            aria-describedby={ACCOUNT_HINT_ID}
          >
            {options.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </FormField>
        <p id={ACCOUNT_HINT_ID} className="mt-1.5 text-caption text-text-muted">
          {t("accountHint")}
        </p>
      </div>
      <noscript>
        <Button type="submit" variant="secondary" className="w-full">
          {t("show")}
        </Button>
      </noscript>
    </form>
  );
}
