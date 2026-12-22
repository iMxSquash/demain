import { useTranslations } from "next-intl";

import { Select } from "../../components/select";
import { useIsHydrated } from "../../components/use-is-hydrated";
import { isWholeNumberDraft } from "../../domain/amount-syntax";
import { DraftTextInput } from "../draft-text-input";
import { CONTROL_CLASS, FormField } from "../form-field";
import {
  BUSINESS_DAY_RULES,
  repetitionChoiceOf,
  REPETITION_NUMBER_UNIT,
  type RepetitionChoice,
  type SharedFieldsProps,
} from "./planned-item-form-data";

interface RepetitionFieldsProps extends SharedFieldsProps {
  choices: readonly RepetitionChoice[];
  repetition: RepetitionChoice;
  onRepetitionChange: (repetition: RepetitionChoice) => void;
}

/** How a planned item repeats, and the number the repetition counts when it counts one. */
export function RepetitionFields({
  id,
  values,
  errorOf,
  resultCount,
  choices,
  repetition,
  onRepetitionChange,
}: RepetitionFieldsProps) {
  const t = useTranslations("planned.form");
  const isHydrated = useIsHydrated();
  const numberUnit = REPETITION_NUMBER_UNIT[repetition];

  return (
    <>
      <FormField id={`${id}repetition`} label={t("repetition")} error={errorOf("repetition")}>
        {/* Not a controlled `value`: the form reset after an action puts a controlled select back
            on its first option, and only a `defaultValue` (remounted by the key) survives it. */}
        <Select
          key={resultCount}
          id={`${id}repetition`}
          name="repetition"
          defaultValue={repetition}
          onChange={(event) => onRepetitionChange(repetitionChoiceOf(event.target.value))}
        >
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {t(`repetitions.${choice}`)}
            </option>
          ))}
        </Select>
      </FormField>

      {numberUnit !== undefined || !isHydrated ? (
        <FormField
          id={`${id}repetitionValue`}
          label={
            numberUnit === undefined ? t("repetitionValue") : t(`repetitionValues.${numberUnit}`)
          }
          error={errorOf("repetitionValue")}
        >
          <DraftTextInput
            id={`${id}repetitionValue`}
            name="repetitionValue"
            inputMode="numeric"
            isDraft={isWholeNumberDraft}
            refusalMessage="wholeNumberCharacterRefused"
            defaultValue={values.repetitionValue}
            className={CONTROL_CLASS}
          />
        </FormField>
      ) : null}
    </>
  );
}

/** What happens to a date that falls on a weekend. */
export function BusinessDayField({ id, values, errorOf, resultCount }: SharedFieldsProps) {
  const t = useTranslations("planned.form");

  return (
    <FormField
      id={`${id}businessDayRule`}
      label={t("businessDay")}
      hint={t("businessDayHint")}
      error={errorOf("businessDayRule")}
    >
      <Select
        key={resultCount}
        id={`${id}businessDayRule`}
        name="businessDayRule"
        defaultValue={values.businessDayRule}
      >
        {BUSINESS_DAY_RULES.map((rule) => (
          <option key={rule} value={rule}>
            {t(`businessDayRules.${rule}`)}
          </option>
        ))}
      </Select>
    </FormField>
  );
}
