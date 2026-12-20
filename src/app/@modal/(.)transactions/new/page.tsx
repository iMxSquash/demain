import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { AddTransactionDialog } from "../../../transactions/add-transaction-dialog";
import {
  AddTransactionEntry,
  AddTransactionLoading,
} from "../../../transactions/add-transaction-entry";

/** `/transactions/new` opened from a page of the app: the flow in a dialog over that page. */
export default async function AddTransactionModal() {
  const t = await getTranslations("transactions");

  return (
    <AddTransactionDialog title={t("addHeading")} closeLabel={t("add.close")}>
      <Suspense fallback={<AddTransactionLoading />}>
        <AddTransactionEntry />
      </Suspense>
    </AddTransactionDialog>
  );
}
