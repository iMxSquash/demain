import { useTranslations } from "next-intl";

import { AmountInput } from "../amount-input";
import { FormField } from "../form-field";

type PlannedAmountFieldProps = {
  id: string;
  defaultValue: string;
  error: string | undefined;
  isRolling: boolean;
};

/** The amount of a planned item: the starting estimate when a rolling average follows it. */
export function PlannedAmountField({
  id,
  defaultValue,
  error,
  isRolling,
}: PlannedAmountFieldProps) {
  const t = useTranslations("planned.form");

  return (
    <FormField
      id={id}
      label={isRolling ? t("startingEstimate") : t("amount")}
      error={error}
      hint={isRolling ? `${t("amountHint")} ${t("startingEstimateHint")}` : t("amountHint")}
    >
      <AmountInput id={id} name="amount" defaultValue={defaultValue} required />
    </FormField>
  );
}
