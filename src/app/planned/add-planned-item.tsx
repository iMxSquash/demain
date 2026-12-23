import { useTranslations } from "next-intl";
import { Suspense } from "react";

import {
  DEFAULT_AVERAGE_WINDOW,
  DEFAULT_MATCH_AMOUNT_TOLERANCE_BP,
  DEFAULT_MATCH_WINDOW_DAYS,
  formatTolerancePercent,
} from "../../domain/planned-item";
import { AddDialog, type AddDialogVariant } from "../add-dialog";
import { createPlannedItemAction } from "./actions";
import { readPlanned } from "./planned-data";
import { PlannedItemForm } from "./planned-item-form";
import {
  DEFAULT_AMOUNT_MODE,
  DEFAULT_FORM_KIND,
  DEFAULT_REPETITION,
} from "./planned-item-form-data";
import { FormLoading } from "../form-loading";

const NEW_PLANNED_ITEM_DEFAULTS = {
  name: "",
  kind: DEFAULT_FORM_KIND,
  accountId: "",
  destinationAccountId: "",
  categoryId: "",
  startDate: "",
  endDate: "",
  repetition: DEFAULT_REPETITION,
  repetitionValue: "",
  businessDayRule: "none",
  amount: "",
  amountMode: DEFAULT_AMOUNT_MODE,
  averageWindow: String(DEFAULT_AVERAGE_WINDOW),
  acceptsMultipleTransactions: "",
  provisionLabelFilter: "",
  matchWindowDays: String(DEFAULT_MATCH_WINDOW_DAYS),
  matchTolerancePercent: formatTolerancePercent(DEFAULT_MATCH_AMOUNT_TOLERANCE_BP),
};

/** "Add a planned item" and its dialog. Only where an active account exists: the form needs one. */
export function AddPlannedItem({ variant }: { variant?: AddDialogVariant }) {
  const t = useTranslations("planned");

  return (
    <AddDialog label={t("addHeading")} variant={variant}>
      <Suspense fallback={<FormLoading count={8} />}>
        <NewPlannedItem />
      </Suspense>
    </AddDialog>
  );
}

async function NewPlannedItem() {
  const { accounts, categories } = await readPlanned();

  return (
    <PlannedItemForm
      action={createPlannedItemAction}
      initialValues={NEW_PLANNED_ITEM_DEFAULTS}
      accounts={accounts.filter((account) => !account.archived)}
      categories={categories}
    />
  );
}
