import { Plus } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";

import { buttonClass } from "../../components/button-class";
import { Icon } from "../../components/icon";
import { ADD_TRANSACTION_PATH } from "./add-transaction-layout";

/** The action of an empty state that lacks a transaction: the add flow opens over the page. */
export function AddTransactionLink() {
  const t = useTranslations("transactions");

  return (
    <Link href={ADD_TRANSACTION_PATH} className={buttonClass("secondary")}>
      <Icon icon={Plus} />
      {t("emptyAction")}
    </Link>
  );
}
