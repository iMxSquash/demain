import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";

import { Amount } from "../../components/amount";
import { Icon } from "../../components/icon";
import { formatDisplayAmount } from "../../domain/money";
import type { Transaction } from "../../ledger/transactions";

/**
 * The amount of a row on the transaction screens (DESIGN.md section 27, "Colour of amounts"): money
 * in is green with its +, money out uncoloured with its −, a transfer has arrows and no sign.
 */
export function TransactionAmount({
  kind,
  amount,
  currency,
  locale,
}: Pick<Transaction, "kind" | "amount"> & { currency: string; locale: string }) {
  const t = useTranslations("transactions");

  if (kind === "transfer") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <Icon icon={ArrowsLeftRight} size={18} label={t("internalTransfer")} />
        <Amount>{formatDisplayAmount(Math.abs(amount), currency, locale)}</Amount>
      </span>
    );
  }
  return (
    <span className={`whitespace-nowrap ${amount > 0 ? "text-positive" : ""}`}>
      <Amount>{formatDisplayAmount(amount, currency, locale, "exceptZero")}</Amount>
    </span>
  );
}
