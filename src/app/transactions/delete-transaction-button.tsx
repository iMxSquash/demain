import { Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";

import { Icon } from "../../components/icon";
import type { Transaction } from "../../ledger/transactions";
import { ConfirmActionButton } from "../confirm-action-button";

/** Deletes a transaction, or both legs of a transfer, after a confirmation. */
export function DeleteTransactionButton({
  transaction,
  action,
}: {
  transaction: Pick<Transaction, "label" | "kind">;
  action: () => Promise<void>;
}) {
  const t = useTranslations("transactions");
  const isTransfer = transaction.kind === "transfer";

  return (
    <ConfirmActionButton
      action={action}
      label={isTransfer ? t("deleteTransfer") : t("delete")}
      icon={<Icon icon={Trash} />}
      subject={transaction.label}
      title={t("deleteTitle", { label: transaction.label })}
      message={isTransfer ? t("deleteTransferMessage") : t("deleteMessage")}
      confirmLabel={t("deleteConfirm")}
    />
  );
}
