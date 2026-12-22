"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { Button } from "../../components/button";
import { DatePicker } from "../../components/date-picker";
import { FieldError, FORM_CLASS, FormField, FormRow } from "../form-field";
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
  const common = useTranslations("common");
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

      {/* A refusal that no control shows, such as a failed save, is told above the button. */}
      {state !== null && state.field === undefined ? <FieldError message={state.message} /> : null}

      <Button
        type="submit"
        variant="secondary"
        pending={isPending}
        pendingLabel={common("pending")}
        className="self-start"
      >
        {t("submit")}
      </Button>
    </form>
  );
}
