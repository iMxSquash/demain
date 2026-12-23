"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { DatePicker } from "../../components/date-picker";
import { useSavedAction } from "../add-dialog";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormFooter, FormRow } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import type { RateFormState, RateFormValues } from "./currency-form-data";

interface RateFormProps {
  action: (previous: RateFormState | null, formData: FormData) => Promise<RateFormState | null>;
  initialValues: RateFormValues;
}

export function RateForm({ action, initialValues }: RateFormProps) {
  const t = useTranslations("currencies");
  const [state, formAction, isPending] = useActionState(useSavedAction(action), null);
  const formRef = useFocusFirstError(state);
  // After a failed submit the typed values come back with the error.
  const values = state?.values ?? initialValues;

  const errorOf = (field: keyof RateFormValues) =>
    state?.field === field ? state.message : undefined;
  const controlProps = (field: keyof RateFormValues) => ({
    id: field,
    name: field,
    defaultValue: values[field],
  });

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      <FormField id="date" label={t("form.date")} error={errorOf("date")}>
        <DatePicker {...controlProps("date")} required />
      </FormField>

      <FormRow>
        <FormField
          id="base"
          label={t("form.base")}
          hint={t("form.baseHint")}
          error={errorOf("base")}
        >
          <input
            {...controlProps("base")}
            className={CONTROL_CLASS}
            type="text"
            maxLength={3}
            required
            autoComplete="off"
          />
        </FormField>

        <FormField
          id="quote"
          label={t("form.quote")}
          hint={t("form.quoteHint")}
          error={errorOf("quote")}
        >
          <input
            {...controlProps("quote")}
            className={CONTROL_CLASS}
            type="text"
            maxLength={3}
            required
            autoComplete="off"
          />
        </FormField>
      </FormRow>

      <FormField id="rate" label={t("form.rate")} hint={t("form.rateHint")} error={errorOf("rate")}>
        <input
          {...controlProps("rate")}
          className={CONTROL_CLASS}
          type="text"
          inputMode="decimal"
          required
          autoComplete="off"
        />
      </FormField>

      <FormFooter
        error={state?.field === undefined ? state?.message : undefined}
        isPending={isPending}
      >
        {t("rateSubmit")}
      </FormFooter>
    </form>
  );
}
