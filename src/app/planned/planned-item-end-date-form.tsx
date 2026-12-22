"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { DatePicker } from "../../components/date-picker";
import { FORM_CLASS, FormField, FormFooter, FormRow } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import type {
  PlannedItemEndDateFormState,
  PlannedItemEndDateFormValues,
} from "./planned-item-form-data";

interface PlannedItemEndDateFormProps {
  action: (
    previous: PlannedItemEndDateFormState | null,
    formData: FormData,
  ) => Promise<PlannedItemEndDateFormState | null>;
  initialValues: PlannedItemEndDateFormValues;
}

/** Sets the last date a repeating planned item can fall on, or clears it when left empty. */
export function PlannedItemEndDateForm({ action, initialValues }: PlannedItemEndDateFormProps) {
  const t = useTranslations("planned.endDateForm");
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  const values = state?.values ?? initialValues;

  // Unique id: a page left behind stays in the document, with its own `endDate` field.
  const id = useId();

  return (
    <form ref={formRef} action={formAction} noValidate className={FORM_CLASS}>
      <FormRow>
        <FormField
          id={id}
          label={t("endDate")}
          optional
          hint={t("hint")}
          error={state?.field === "endDate" ? state.message : undefined}
        >
          <DatePicker id={id} name="endDate" defaultValue={values.endDate} />
        </FormField>
      </FormRow>

      <FormFooter
        error={state?.field === undefined ? state?.message : undefined}
        isPending={isPending}
        variant="secondary"
      >
        {t("submit")}
      </FormFooter>
    </form>
  );
}
