"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { createContext, use, useActionState, useState, type ReactNode } from "react";

import { Button } from "../../../components/button";
import { DatePicker } from "../../../components/date-picker";
import { SECONDARY_LINK_CLASS } from "../../../components/data-display";
import { Select } from "../../../components/select";
import { MAX_LABEL_LENGTH } from "../../../domain/modification-label";
import { AmountInput } from "../../amount-input";
import { CONTROL_CLASS, FormField } from "../../form-field";
import { useFocusFirstError } from "../../use-focus-first-error";
import type { FieldsProps, FormValues, ModificationFormState } from "./modification-registry";

interface FieldContext {
  values: FormValues;
  state: ModificationFormState | null;
  /** Counts the results, so that a key remounts the native controls the form reset sent back. */
  resultCount: number;
}

const FieldContext = createContext<FieldContext>({ values: {}, state: null, resultCount: 0 });

/** What a field of a type form needs: its id, name, value after a refusal, error and remount key. */
function useField(name: string) {
  const { values, state, resultCount } = use(FieldContext);
  return {
    key: `${name}-${resultCount}`,
    error: state?.field === name ? state.message : undefined,
    control: { id: name, name, defaultValue: values[name] ?? "" },
  };
}

const FULL_WIDTH_CLASS = "@min-[640px]:col-span-2";

interface ModificationFormProps {
  action: (
    previous: ModificationFormState | null,
    formData: FormData,
  ) => Promise<ModificationFormState | null>;
  initialValues: FormValues;
  submitLabel: string;
  pendingLabel: string;
  cancelHref: string;
  /** The fields of the type, from its entry of the registry. */
  children: ReactNode;
}

/**
 * The frame every modification form shares (DESIGN section 19): the label, the fields of the
 * type, Save and Cancel. A refusal on a field is shown under it and takes the focus; any other
 * one is a line above Save.
 */
export function ModificationForm({
  action,
  initialValues,
  submitLabel,
  pendingLabel,
  cancelHref,
  children,
}: ModificationFormProps) {
  const t = useTranslations("simulations.editor.form");
  const common = useTranslations("common");
  const [resultCount, setResultCount] = useState(0);
  const [state, formAction, isPending] = useActionState(
    async (previous: ModificationFormState | null, formData: FormData) => {
      const result = await action(previous, formData);
      setResultCount((count) => count + 1);
      return result;
    },
    null,
  );
  const formRef = useFocusFirstError(state);
  const values = state?.values ?? initialValues;
  const label = useField("label");
  const hasOwnField = state?.field !== undefined;

  return (
    <div className="@container rounded-card bg-surface p-4 @min-[640px]:p-6">
      <form
        ref={formRef}
        action={formAction}
        noValidate
        className="grid gap-4 @min-[640px]:grid-cols-2"
      >
        <FieldContext value={{ values, state, resultCount }}>
          <div className={FULL_WIDTH_CLASS}>
            <FormField id="label" label={t("label")} hint={t("labelHint")} error={label.error}>
              <input
                id="label"
                name="label"
                defaultValue={values.label ?? ""}
                type="text"
                required
                maxLength={MAX_LABEL_LENGTH}
                autoComplete="off"
                className={CONTROL_CLASS}
              />
            </FormField>
          </div>
          {children}
        </FieldContext>

        {state !== null && !hasOwnField ? (
          <p role="alert" className={`${FULL_WIDTH_CLASS} font-medium text-negative`}>
            {common("error", { message: state.message })}
          </p>
        ) : null}

        {/* Cancel is a link: Enter in a field submits the first button of a form, which must be Save. */}
        <div className={`flex flex-col gap-2 @min-[640px]:flex-row ${FULL_WIDTH_CLASS}`}>
          <Button
            type="submit"
            pending={isPending}
            pendingLabel={pendingLabel}
            className="min-h-13 w-full @min-[640px]:w-auto"
          >
            {submitLabel}
          </Button>
          <Link href={cancelHref} className={`${SECONDARY_LINK_CLASS} min-h-13`}>
            {t("cancel")}
          </Link>
        </div>
      </form>
    </div>
  );
}

/** The options of a Select: the active ones, and the stored one even when archived, worded so. */
function options(
  items: FieldsProps["lookups"]["accounts" | "categories"],
  current: string,
  archivedName: (name: string) => string,
) {
  return items
    .filter((item) => !item.archived || String(item.id) === current)
    .map((item) => (
      <option key={item.id} value={item.id}>
        {item.archived ? archivedName(item.name) : item.name}
      </option>
    ));
}

/** Account, date after today, amount without a sign and an optional category (D7). */
export function OneOffPurchaseFields({ lookups }: FieldsProps) {
  const t = useTranslations("simulations.editor");
  const archivedName = (name: string) => t("archivedOption", { name });
  const account = useField("accountId");
  const date = useField("date");
  const amount = useField("amount");
  const category = useField("categoryId");

  return (
    <>
      <FormField id="accountId" label={t("form.account")} error={account.error}>
        <Select key={account.key} {...account.control}>
          {options(lookups.accounts, account.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <FormField id="categoryId" label={t("form.category")} optional error={category.error}>
        <Select key={category.key} {...category.control}>
          <option value="">{t("form.noCategory")}</option>
          {options(lookups.categories, category.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <FormField id="date" label={t("form.date")} hint={t("form.dateHint")} error={date.error}>
        <DatePicker key={date.key} {...date.control} required />
      </FormField>
      <FormField
        id="amount"
        label={t("form.amount")}
        hint={t("form.amountHint")}
        error={amount.error}
      >
        <AmountInput {...amount.control} className={CONTROL_CLASS} required />
      </FormField>
    </>
  );
}
