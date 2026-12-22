import { useTranslations } from "next-intl";
import { Fragment } from "react";

import { ChoiceChips, type ChipOption } from "../../components/choice-chips";
import { useIsHydrated } from "../../components/use-is-hydrated";
import { AMOUNT_MODES, AVERAGE_WINDOWS } from "../../domain/planned-item";
import { AmountInput } from "../amount-input";
import { FormField, FormRow } from "../form-field";
import { ROLLING_AVERAGE_MODE, type SharedFieldsProps } from "./planned-item-form-data";

interface PlannedAmountFieldsProps extends SharedFieldsProps {
  mode: string;
  onModeChange: (mode: string) => void;
  averageWindow: string;
  onAverageWindowChange: (averageWindow: string) => void;
}

const WINDOW_OPTIONS: readonly ChipOption[] = AVERAGE_WINDOWS.map((window) => ({
  value: String(window),
  label: String(window),
}));

/**
 * The amount of a planned item (DESIGN section 17): its mode, the number of occurrences averaged in
 * rolling average mode, and the amount, which is then the starting estimate.
 */
export function PlannedAmountFields({
  id,
  values,
  errorOf,
  resultCount,
  mode,
  onModeChange,
  averageWindow,
  onAverageWindowChange,
}: PlannedAmountFieldsProps) {
  const t = useTranslations("planned.form");
  const isHydrated = useIsHydrated();
  const isRolling = mode === ROLLING_AVERAGE_MODE;
  const modeOptions = AMOUNT_MODES.map((option) => ({
    value: option,
    label: t(`amountModes.${option}`),
  }));

  return (
    <>
      <Fragment key={resultCount}>
        <div>
          <ChoiceChips
            id={`${id}amountMode`}
            legend={t("amountMode")}
            name="amountMode"
            value={mode}
            onChange={onModeChange}
            options={modeOptions}
            layout="row"
            error={errorOf("amountMode")}
          />
          <p className="mt-2 text-caption text-text-muted">{t("amountModeHint")}</p>
        </div>
        {/* Without JavaScript the mode cannot show the window: it is always there, the server drops it. */}
        {isRolling || !isHydrated ? (
          <ChoiceChips
            id={`${id}averageWindow`}
            legend={t("averageWindow")}
            name="averageWindow"
            value={averageWindow}
            onChange={onAverageWindowChange}
            options={WINDOW_OPTIONS}
            layout="row"
            error={errorOf("averageWindow")}
          />
        ) : null}
      </Fragment>

      <FormRow>
        <FormField
          id={`${id}amount`}
          label={isRolling ? t("startingEstimate") : t("amount")}
          error={errorOf("amount")}
          hint={isRolling ? `${t("amountHint")} ${t("startingEstimateHint")}` : t("amountHint")}
        >
          <AmountInput id={`${id}amount`} name="amount" defaultValue={values.amount} required />
        </FormField>
      </FormRow>
    </>
  );
}
