"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId } from "react";

import { RULE_OPERATORS } from "../../domain/categorization-rule";
import { useSavedAction } from "../add-dialog";
import { EntitySelect } from "../entity-select";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormFooter, FormRow } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import type { RuleFormField, RuleFormState, RuleFormValues } from "./rule-form-data";
import { Select } from "../../components/select";

interface RuleFormProps {
  action: (previous: RuleFormState | null, formData: FormData) => Promise<RuleFormState | null>;
  /** The stored rule on the edit page; an empty form when it is left out. */
  initialValues?: RuleFormValues;
  /** The accounts and categories the user may pick. */
  accounts: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  submitLabel: string;
}

export function RuleForm({
  action,
  initialValues,
  accounts,
  categories,
  submitLabel,
}: RuleFormProps) {
  const t = useTranslations("rules");
  const [state, formAction, isPending] = useActionState(useSavedAction(action), null);
  const formRef = useFocusFirstError(state);
  const values = state?.values ?? initialValues;
  const errorOf = (field: RuleFormField) => (state?.field === field ? state.message : undefined);
  // Unique ids: the previous page stays hidden in the document, and may hold this form too.
  const id = useId();

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      <FormRow>
        <FormField id={`${id}operator`} label={t("operator")} error={errorOf("operator")}>
          {/* The key remounts the select: after the automatic form reset React
              does not re-apply a changed defaultValue to the options. */}
          <Select
            key={values?.operator}
            id={`${id}operator`}
            name="operator"
            defaultValue={values?.operator ?? "contains"}
          >
            {RULE_OPERATORS.map((operator) => (
              <option key={operator} value={operator}>
                {t(`operators.${operator}`)}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id={`${id}value`} label={t("value")} error={errorOf("value")}>
          <input
            id={`${id}value`}
            name="value"
            type="text"
            defaultValue={values?.value ?? ""}
            required
            autoComplete="off"
            className={CONTROL_CLASS}
          />
        </FormField>
      </FormRow>

      <FormRow>
        <FormField id={`${id}accountId`} label={t("account")} error={errorOf("accountId")}>
          <EntitySelect
            key={values?.accountId}
            id={`${id}accountId`}
            name="accountId"
            defaultValue={values?.accountId ?? ""}
            options={accounts}
            placeholder={t("allAccounts")}
          />
        </FormField>

        <FormField id={`${id}categoryId`} label={t("category")} error={errorOf("categoryId")}>
          <EntitySelect
            key={values?.categoryId}
            id={`${id}categoryId`}
            name="categoryId"
            defaultValue={values?.categoryId ?? ""}
            required
            options={categories}
            placeholder={t("chooseCategory")}
          />
        </FormField>
      </FormRow>

      <FormFooter
        error={state?.field === undefined ? state?.message : undefined}
        isPending={isPending}
      >
        {submitLabel}
      </FormFooter>
    </form>
  );
}
