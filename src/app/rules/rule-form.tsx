"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "../../components/button";
import { RULE_OPERATORS } from "../../domain/categorization-rule";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormRow } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import type { RuleFormField, RuleFormState } from "./rule-form-data";
import { Select } from "../../components/select";

interface RuleFormProps {
  action: (previous: RuleFormState | null, formData: FormData) => Promise<RuleFormState | null>;
  /** Active accounts and categories the user may pick. */
  accounts: { id: number; name: string }[];
  categories: { id: number; name: string }[];
}

export function RuleForm({ action, accounts, categories }: RuleFormProps) {
  const t = useTranslations("rules");
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  const values = state?.values;
  const errorOf = (field: RuleFormField) => (state?.field === field ? state.message : undefined);

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      <FormRow>
        <FormField id="operator" label={t("operator")} error={errorOf("operator")}>
          <Select id="operator" name="operator" defaultValue={values?.operator ?? "contains"}>
            {RULE_OPERATORS.map((operator) => (
              <option key={operator} value={operator}>
                {t(`operators.${operator}`)}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="value" label={t("value")} error={errorOf("value")}>
          <input
            id="value"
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
        <FormField id="accountId" label={t("account")} error={errorOf("accountId")}>
          <Select id="accountId" name="accountId" defaultValue={values?.accountId ?? ""}>
            <option value="">{t("allAccounts")}</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="categoryId" label={t("category")} error={errorOf("categoryId")}>
          <Select
            id="categoryId"
            name="categoryId"
            defaultValue={values?.categoryId ?? ""}
            required
          >
            <option value="">{t("chooseCategory")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </FormField>
      </FormRow>

      <Button
        type="submit"
        pending={isPending}
        pendingLabel={t("addSubmitPending")}
        className="self-start"
      >
        {t("addSubmit")}
      </Button>
    </form>
  );
}
