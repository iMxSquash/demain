"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { EntitySelect } from "../entity-select";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormFooter } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import { MatchingFields, ProvisionMatchingNote } from "./matching-fields";
import type { PlannedOption } from "./planned-item-form";
import type {
  PlannedItemDetailsFormField,
  PlannedItemDetailsFormState,
  PlannedItemDetailsFormValues,
} from "./planned-item-form-data";

interface PlannedItemDetailsFormProps {
  action: (
    previous: PlannedItemDetailsFormState | null,
    formData: FormData,
  ) => Promise<PlannedItemDetailsFormState | null>;
  initialValues: PlannedItemDetailsFormValues;
  /** Active categories only. */
  categories: PlannedOption[];
  /** A transfer has no category: the field is not offered. */
  hasCategory: boolean;
  /** A provision has a label filter and no matching settings; it cannot become one later. */
  isProvision: boolean;
}

/** The details of a planned item that change without a new version. */
export function PlannedItemDetailsForm({
  action,
  initialValues,
  categories,
  hasCategory,
  isProvision,
}: PlannedItemDetailsFormProps) {
  const t = useTranslations("planned");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  const values = state?.values ?? initialValues;

  // Unique ids: a page left behind stays in the document, with its own `name` or `categoryId` field.
  const id = useId();
  const errorOf = (field: PlannedItemDetailsFormField) =>
    state?.field === field ? state.message : undefined;

  return (
    <form ref={formRef} action={formAction} noValidate className={FORM_CLASS}>
      <FormField id={`${id}name`} label={t("form.name")} error={errorOf("name")}>
        <input
          id={`${id}name`}
          name="name"
          defaultValue={values.name}
          className={CONTROL_CLASS}
          type="text"
          required
          autoComplete="off"
        />
      </FormField>

      {hasCategory ? (
        <FormField
          id={`${id}categoryId`}
          label={t("form.category")}
          optional
          error={errorOf("categoryId")}
        >
          {/* The key remounts the select: after the automatic form reset React does not
              re-apply a changed defaultValue to the options. */}
          <EntitySelect
            key={values.categoryId}
            id={`${id}categoryId`}
            name="categoryId"
            defaultValue={values.categoryId}
            options={categories}
            placeholder={common("none")}
          />
        </FormField>
      ) : null}

      {isProvision ? (
        <>
          <FormField
            id={`${id}provisionLabelFilter`}
            label={t("form.provisionLabelFilter")}
            optional
            hint={t("form.provisionLabelFilterHint")}
            error={errorOf("provisionLabelFilter")}
          >
            <input
              id={`${id}provisionLabelFilter`}
              name="provisionLabelFilter"
              defaultValue={values.provisionLabelFilter}
              className={CONTROL_CLASS}
              type="text"
              autoComplete="off"
            />
          </FormField>
          <ProvisionMatchingNote
            windowDays={values.matchWindowDays}
            tolerancePercent={values.matchTolerancePercent}
          />
        </>
      ) : (
        <MatchingFields
          windowDays={values.matchWindowDays}
          tolerancePercent={values.matchTolerancePercent}
          windowError={errorOf("matchWindowDays")}
          toleranceError={errorOf("matchTolerancePercent")}
        />
      )}

      <FormFooter
        error={state?.field === undefined ? state?.message : undefined}
        isPending={isPending}
        variant="secondary"
      >
        {t("saveDetails")}
      </FormFooter>
    </form>
  );
}
