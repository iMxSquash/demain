"use client";

import { useLocale, useTranslations } from "next-intl";

import { TextWithAmounts } from "../../components/amount";
import { Checkbox } from "../../components/checkbox";
import type { BankBalance } from "../../domain/bank-balance";
import { formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";

interface OpeningChoiceProps {
  balance: BankBalance;
  fileName: string;
  currency: string;
  /** The opening balance of the account now, in minor units: said when it is not zero. */
  replacedBalance: number;
  isTaken: boolean;
  isBusy: boolean;
  onTakenChange: (isTaken: boolean) => void;
}

/** The balance the first statement starts from, which opens the account unless it is unchecked. */
export function OpeningChoice({
  balance,
  fileName,
  currency,
  replacedBalance,
  isTaken,
  isBusy,
  onTakenChange,
}: OpeningChoiceProps) {
  const t = useTranslations("imports.staged.opening");
  const locale = useLocale();

  return (
    <Checkbox
      checked={isTaken}
      disabled={isBusy}
      onChange={(event) => onTakenChange(event.currentTarget.checked)}
      label={
        <span className="flex flex-col gap-1 wrap-anywhere">
          <span>
            <TextWithAmounts
              text={t("label", {
                amount: formatDisplayAmount(balance.amount, currency, locale),
                date: formatCalendarDate(balance.date, locale),
                name: fileName,
              })}
              currency={currency}
            />
          </span>
          {replacedBalance === 0 ? null : (
            <span className="text-caption text-text-muted">
              <TextWithAmounts
                text={t("replaces", {
                  amount: formatDisplayAmount(replacedBalance, currency, locale),
                })}
                currency={currency}
              />
            </span>
          )}
        </span>
      }
    />
  );
}
