"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { useSavedAction } from "../../../add-dialog";
import { EntitySelect } from "../../../entity-select";
import { AmountInput } from "../../../amount-input";
import { BalanceSideField } from "../../../balance-side-field";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormFooter, FormRow } from "../../../form-field";
import { useFocusFirstError } from "../../../use-focus-first-error";
import type {
  BalanceAssertionFormState,
  BalanceAssertionFormValues,
} from "./balance-assertion-form-data";
import { DatePicker } from "../../../../components/date-picker";

interface BalanceAssertionFormProps {
  action: (
    previous: BalanceAssertionFormState | null,
    formData: FormData,
  ) => Promise<BalanceAssertionFormState | null>;
  initialValues: BalanceAssertionFormValues;
  /** Offers a selector when the account is not already given by the route. */
  accounts?: readonly { id: number; name: string }[];
}

export function BalanceAssertionForm({
  action,
  initialValues,
  accounts,
}: BalanceAssertionFormProps) {
  const t = useTranslations("balances");
  const [state, formAction, isPending] = useActionState(useSavedAction(action), null);
  const formRef = useFocusFirstError(state);
  // After a failed submit the typed values come back with the error.
  const values = state?.values ?? initialValues;

  const errorOf = (field: keyof BalanceAssertionFormValues) =>
    state?.field === field ? state.message : undefined;
  const controlProps = (field: keyof BalanceAssertionFormValues) => ({
    id: field,
    name: field,
    defaultValue: values[field],
  });

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      {accounts === undefined ? null : (
        <FormField id="accountId" label={t("form.account")} error={errorOf("accountId")}>
          <EntitySelect
            {...controlProps("accountId")}
            required
            options={accounts}
            placeholder={t("chooseAccount")}
          />
        </FormField>
      )}

      <FormField id="date" label={t("form.date")} hint={t("form.dateHint")} error={errorOf("date")}>
        <DatePicker {...controlProps("date")} required />
      </FormField>

      <FormRow>
        <FormField id="amount" label={t("form.amount")} error={errorOf("amount")}>
          <AmountInput {...controlProps("amount")} required />
        </FormField>

        <BalanceSideField name="side" value={values.side} error={errorOf("side")} />
      </FormRow>

      <FormField id="note" label={t("form.note")} optional>
        <input {...controlProps("note")} className={CONTROL_CLASS} type="text" autoComplete="off" />
      </FormField>

      <FormFooter
        error={state?.field === undefined ? state?.message : undefined}
        isPending={isPending}
      >
        {t("submit")}
      </FormFooter>
    </form>
  );
}
