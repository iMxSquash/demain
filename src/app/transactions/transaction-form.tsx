"use client";

import { useTranslations } from "next-intl";
import { useActionState, type ComponentProps } from "react";

import { Button } from "../../components/button";
import { Icon } from "../../components/icon";
import { ENTERED_TRANSACTION_KINDS, PAYMENT_MODES } from "../../domain/transaction";
import { AmountInput } from "../amount-input";
import { CONTROL_CLASS, FIELD_LABEL_CLASS, FieldError, FORM_CLASS, FormField } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import { KIND_ICON } from "./kind-segments";
import type {
  TransactionFormField,
  TransactionFormState,
  TransactionFormValues,
} from "./transaction-form-data";
import { DatePicker } from "../../components/date-picker";
import { Select } from "../../components/select";

export interface AccountOption {
  id: number;
  name: string;
  currency: string;
  kind: string;
}

export interface CategoryOption {
  id: number;
  name: string;
  icon: string;
}

interface TransactionFormProps {
  action: (
    previous: TransactionFormState | null,
    formData: FormData,
  ) => Promise<TransactionFormState | null>;
  initialValues: TransactionFormValues;
  /** Active accounts only: no transaction can be entered on an archived one. */
  accounts: AccountOption[];
  /** Active categories, plus the one the transaction already has if archived. */
  categories: CategoryOption[];
  submitLabel: string;
}

export function TransactionForm({
  action,
  initialValues,
  accounts,
  categories,
  submitLabel,
}: TransactionFormProps) {
  const t = useTranslations("transactions");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  // After a submit the typed values come back with the result.
  const values = state?.values ?? initialValues;

  const errorOf = (field: TransactionFormField) =>
    state?.status === "error" && state.field === field ? state.message : undefined;
  const controlProps = (field: TransactionFormField) => ({
    id: field,
    name: field,
    defaultValue: values[field],
  });

  return (
    <form ref={formRef} action={formAction} className={`group/form ${FORM_CLASS}`} noValidate>
      {state?.status === "notice" ? <p role="status">{state.message}</p> : null}

      <FormField id="accountId" label={t("form.account")} error={errorOf("accountId")}>
        {/* The key remounts the select: after the automatic form reset React
            does not re-apply a changed defaultValue to the options. */}
        <Select key={values.accountId} {...controlProps("accountId")}>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name} ({account.currency})
            </option>
          ))}
        </Select>
      </FormField>

      <FormField id="date" label={t("form.date")} error={errorOf("date")}>
        <DatePicker {...controlProps("date")} required />
      </FormField>

      <KindField value={values.kind} error={errorOf("kind")} />

      <FormField
        id="amount"
        label={t("form.amount")}
        hint={t("form.amountHint")}
        error={errorOf("amount")}
      >
        <SignedAmountInput {...controlProps("amount")} required />
      </FormField>

      <FormField id="label" label={t("form.label")} error={errorOf("label")}>
        <input
          {...controlProps("label")}
          className={CONTROL_CLASS}
          type="text"
          required
          autoComplete="off"
        />
      </FormField>

      <FormField id="description" label={t("form.note")} optional error={errorOf("description")}>
        <input
          {...controlProps("description")}
          className={CONTROL_CLASS}
          type="text"
          autoComplete="off"
        />
      </FormField>

      <FormField
        id="categoryId"
        label={t("form.category")}
        optional
        hint={t("form.categoryHint")}
        error={errorOf("categoryId")}
      >
        <Select key={values.categoryId} {...controlProps("categoryId")}>
          <option value="">{common("none")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </FormField>

      <FormField
        id="paymentMode"
        label={t("form.paymentMode")}
        optional
        error={errorOf("paymentMode")}
      >
        <Select key={values.paymentMode} {...controlProps("paymentMode")}>
          <option value="">{common("none")}</option>
          {PAYMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {t(`paymentModes.${mode}`)}
            </option>
          ))}
        </Select>
      </FormField>

      <Button
        type="submit"
        pending={isPending}
        pendingLabel={common("pending")}
        className="self-start"
      >
        {submitLabel}
      </Button>
    </form>
  );
}

/** Native radios, so the choice posts without JavaScript (DESIGN.md section 27, "Type"). */
function KindField({ value, error }: { value: string; error: string | undefined }) {
  const t = useTranslations("transactions");
  const errorId = "kind-error";
  const current = ENTERED_TRANSACTION_KINDS.find((kind) => kind === value) ?? "expense";

  return (
    // The key remounts the radios: React does not re-apply a changed defaultChecked after the
    // form reset that follows an action.
    <fieldset key={current}>
      <legend className={`mb-2 ${FIELD_LABEL_CLASS}`}>{t("form.type")}</legend>
      {/* Utility classes, not an inline style: the CSP forbids style attributes. */}
      <div className="segmented w-full [--n:3] [--segment-height:var(--target-min)] [&_label]:gap-2 [&_label]:px-1">
        {ENTERED_TRANSACTION_KINDS.map((kind) => (
          <label key={kind}>
            <input
              type="radio"
              name="kind"
              value={kind}
              defaultChecked={kind === current}
              aria-describedby={error ? errorId : undefined}
              aria-invalid={error && kind === current ? true : undefined}
            />
            <Icon icon={KIND_ICON[kind]} size={18} />
            {t(`kinds.${kind}`)}
          </label>
        ))}
      </div>
      {error ? (
        <div className="mt-1.5">
          <FieldError id={errorId} message={error} />
        </div>
      ) : null}
    </fieldset>
  );
}

/** The sign the type gives, drawn in the field. The type says it in words, so it is decorative. */
function SignedAmountInput(props: ComponentProps<typeof AmountInput>) {
  const signClass =
    "pointer-events-none absolute top-0 left-4 h-12 items-center text-[1.25rem] leading-none";

  return (
    <div className="relative">
      <AmountInput {...props} className={`${CONTROL_CLASS} pl-10!`} />
      <span
        aria-hidden="true"
        className={`${signClass} hidden group-has-[[value=expense]:checked]/form:flex`}
      >
        {"\u2212"}
      </span>
      <span
        aria-hidden="true"
        className={`${signClass} flex text-positive group-has-[[value=expense]:checked]/form:hidden`}
      >
        +
      </span>
    </div>
  );
}
