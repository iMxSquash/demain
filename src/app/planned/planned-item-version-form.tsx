"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";

import { DatePicker } from "../../components/date-picker";
import { FORM_CLASS, FormField, FormFooter, FormRow } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import { PlannedAmountFields } from "./planned-amount-fields";
import {
  ONCE,
  REPETITION_CHOICES,
  repetitionChoiceOf,
  type PlannedItemVersionFormField,
  type PlannedItemVersionFormState,
  type PlannedItemVersionFormValues,
} from "./planned-item-form-data";
import { BusinessDayField, RepetitionFields } from "./schedule-fields";

const REPEATING_CHOICES = REPETITION_CHOICES.filter((choice) => choice !== ONCE);

interface PlannedItemVersionFormProps {
  action: (
    previous: PlannedItemVersionFormState | null,
    formData: FormData,
  ) => Promise<PlannedItemVersionFormState | null>;
  /** The version in effect today, with an empty effective date. */
  initialValues: PlannedItemVersionFormValues;
  /** A one-off event cannot start to repeat: the repetition is not offered. */
  isOneOff: boolean;
}

/** Changes the amount and the schedule of a planned item from a date, as a new version. */
export function PlannedItemVersionForm({
  action,
  initialValues,
  isOneOff,
}: PlannedItemVersionFormProps) {
  const t = useTranslations("planned.versionForm");
  const [repetition, setRepetition] = useState(() => repetitionChoiceOf(initialValues.repetition));
  const [amountMode, setAmountMode] = useState(initialValues.amountMode);
  const [averageWindow, setAverageWindow] = useState(initialValues.averageWindow);
  // The automatic form reset after an action sends the native controls back to their first state and
  // React does not re-apply an unchanged value: the key remounts the controlled ones after each result.
  // The values it sent back are kept with the key: the action state reaches the page later, and the
  // remounted controls would start from the values before it.
  const [{ resultCount, returned }, setResult] = useState<{
    resultCount: number;
    returned: PlannedItemVersionFormValues | undefined;
  }>({ resultCount: 0, returned: undefined });
  const [state, formAction, isPending] = useActionState(
    async (previous: PlannedItemVersionFormState | null, formData: FormData) => {
      const result = await action(previous, formData);
      const values = result?.values ?? initialValues;
      setRepetition(repetitionChoiceOf(values.repetition));
      setAmountMode(values.amountMode);
      setAverageWindow(values.averageWindow);
      setResult((last) => ({ resultCount: last.resultCount + 1, returned: result?.values }));
      return result;
    },
    null,
  );
  const formRef = useFocusFirstError(state);
  const values = returned ?? initialValues;

  // Unique ids: the other forms of the page, and a page left behind in the document, have these fields.
  const id = useId();
  const errorOf = (field: PlannedItemVersionFormField) =>
    state?.field === field ? state.message : undefined;
  const shared = { id, values, errorOf, resultCount };
  const hasOwnControl = state?.field !== undefined && !(isOneOff && state.field === "repetition");

  return (
    <form ref={formRef} action={formAction} noValidate className={FORM_CLASS}>
      <FormRow>
        <FormField
          id={`${id}effectiveFrom`}
          label={t("effectiveFrom")}
          error={errorOf("effectiveFrom")}
          hint={t("effectiveFromHint")}
        >
          <DatePicker
            id={`${id}effectiveFrom`}
            name="effectiveFrom"
            defaultValue={values.effectiveFrom}
            required
          />
        </FormField>

        {isOneOff ? (
          <input type="hidden" name="repetition" value={ONCE} />
        ) : (
          <RepetitionFields
            {...shared}
            choices={REPEATING_CHOICES}
            repetition={repetition}
            onRepetitionChange={setRepetition}
          />
        )}

        <BusinessDayField {...shared} />
      </FormRow>

      <PlannedAmountFields
        {...shared}
        mode={amountMode}
        onModeChange={setAmountMode}
        averageWindow={averageWindow}
        onAverageWindowChange={setAverageWindow}
      />

      <FormFooter error={hasOwnControl ? undefined : state?.message} isPending={isPending}>
        {t("submit")}
      </FormFooter>
    </form>
  );
}
