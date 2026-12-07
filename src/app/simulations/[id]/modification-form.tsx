"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { createContext, use, useActionState, useState, type ReactNode } from "react";

import { Button } from "../../../components/button";
import { ChoiceChips } from "../../../components/choice-chips";
import { DatePicker } from "../../../components/date-picker";
import { SECONDARY_LINK_CLASS } from "../../../components/data-display";
import { Select } from "../../../components/select";
import { useIsHydrated } from "../../../components/use-is-hydrated";
import { MAX_LABEL_LENGTH } from "../../../domain/modification-label";
import { versionInEffectAt } from "../../../domain/planned-item";
import { versionScheduleText } from "../../planned/planned-item-view";
import { AmountInput } from "../../amount-input";
import { CONTROL_CLASS, FormField } from "../../form-field";
import { useFocusFirstError } from "../../use-focus-first-error";
import type { FieldsProps, FormValues, ModificationFormState } from "./modification-registry";
import {
  isTargetOffered,
  NEW_TARGET,
  signedAmount,
  type PlannedItemLookup,
} from "./modification-targets";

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

/**
 * A value other fields depend on, such as a chip or the target. It starts from the posted value
 * and goes back to it after each result, as the form reset sends the native controls back.
 */
function useChoice(name: string) {
  const { values, resultCount } = use(FieldContext);
  const posted = values[name] ?? "";
  const [choice, setChoice] = useState({ value: posted, resultCount });
  if (choice.resultCount !== resultCount) setChoice({ value: posted, resultCount });
  const value = choice.resultCount === resultCount ? choice.value : posted;
  return [value, (next: string) => setChoice({ value: next, resultCount })] as const;
}

const FULL_WIDTH_CLASS = "@min-[640px]:col-span-2";
const HINT_CLASS = "mt-2 text-caption text-text-muted";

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

/**
 * The options of the offered items of a kind, and of the stored one even when ended or cancelled
 * (owner, 7 Dec 2026). The Select reads its options as direct children: a hook, not a component.
 */
function useTargetOptions(
  { lookups, today }: FieldsProps,
  kind: PlannedItemLookup["kind"],
  current: string,
) {
  const t = useTranslations("simulations.editor");
  const planned = useTranslations("planned");
  const locale = useLocale();
  return lookups.targets
    .filter(
      (item) => item.kind === kind && (isTargetOffered(item, today) || String(item.id) === current),
    )
    .map((item) => {
      const version = versionInEffectAt(item.versions, today);
      const currency = lookups.accounts.find(({ id }) => id === item.accountId)?.currency;
      const schedule = versionScheduleText(planned, locale, item.startDate, version);
      return (
        <option key={item.id} value={item.id}>
          {currency === undefined
            ? item.name
            : t("targetOption", {
                name: item.name,
                schedule,
                amount: signedAmount(version.amount, currency, locale),
              })}
        </option>
      );
    });
}

/**
 * The target Select, then the account and category of a new one. Before the page is interactive
 * every field is in the form, and the server ignores those that do not apply.
 */
function TargetFields({
  lookups,
  today,
  kind,
  label,
  newLabel,
  target,
  onTargetChange,
}: FieldsProps & {
  kind: PlannedItemLookup["kind"];
  label: string;
  newLabel: string;
  target: string;
  onTargetChange: (target: string) => void;
}) {
  const t = useTranslations("simulations.editor");
  const archivedName = (name: string) => t("archivedOption", { name });
  const isHydrated = useIsHydrated();
  const field = useField("target");
  const account = useField("accountId");
  const category = useField("categoryId");
  const targetOptions = useTargetOptions({ lookups, today }, kind, field.control.defaultValue);

  return (
    <>
      <div className={FULL_WIDTH_CLASS}>
        <FormField id="target" label={label} error={field.error}>
          <Select
            key={field.key}
            {...field.control}
            onChange={(event) => onTargetChange(event.target.value)}
          >
            {targetOptions}
            <option value={NEW_TARGET}>{newLabel}</option>
          </Select>
        </FormField>
      </div>
      {target === NEW_TARGET || !isHydrated ? (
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
        </>
      ) : null}
    </>
  );
}

function AmountField({ label, hint }: { label: string; hint: string }) {
  const amount = useField("amount");
  return (
    <FormField id="amount" label={label} hint={hint} error={amount.error}>
      <AmountInput {...amount.control} className={CONTROL_CLASS} required />
    </FormField>
  );
}

function DateField({ name, label, hint }: { name: string; label: string; hint: string }) {
  const date = useField(name);
  return (
    <FormField id={name} label={label} hint={hint} error={date.error}>
      <DatePicker key={date.key} {...date.control} required />
    </FormField>
  );
}

const SUBSCRIPTION_MODES = ["monthly", "yearly", "none"] as const;

/** A planned expense or a new subscription, what it becomes, its amount and start date (D7, type 1). */
export function SubscriptionChangeFields(props: FieldsProps) {
  const t = useTranslations("simulations.editor.form");
  const isHydrated = useIsHydrated();
  const [target, setTarget] = useChoice("target");
  const [mode, setMode] = useChoice("mode");
  const modeField = useField("mode");

  return (
    <>
      <TargetFields
        {...props}
        kind="expense"
        label={t("subscription")}
        newLabel={t("newSubscription")}
        target={target}
        onTargetChange={setTarget}
      />
      <div className={FULL_WIDTH_CLASS}>
        <ChoiceChips
          id="mode"
          legend={t("becomes")}
          name="mode"
          value={mode}
          onChange={setMode}
          options={SUBSCRIPTION_MODES.map((value) => ({ value, label: t(`modes.${value}`) }))}
          layout="row"
          error={modeField.error}
        />
        <p className={HINT_CLASS}>{t("becomesHint")}</p>
      </div>
      {/* Hidden for None, not disabled: there is nothing to enter, and the hint above says why. */}
      {mode !== "none" || !isHydrated ? (
        <AmountField label={t("amount")} hint={t("amountHint")} />
      ) : null}
      <DateField name="startDate" label={t("startDate")} hint={t("startDateHint")} />
    </>
  );
}

/** A planned income or a new one, a new amount or an end, and the effective date (D7, type 4). */
export function IncomeChangeFields(props: FieldsProps) {
  const t = useTranslations("simulations.editor.form");
  const isHydrated = useIsHydrated();
  const [target, setTarget] = useChoice("target");
  const [change, setChange] = useChoice("change");
  const changeField = useField("change");
  const isNew = target === NEW_TARGET;
  // An end has no meaning for a new income (D7): it is not offered.
  const changes = isNew ? (["amount"] as const) : (["amount", "end"] as const);

  return (
    <>
      <TargetFields
        {...props}
        kind="income"
        label={t("income")}
        newLabel={t("newIncome")}
        target={target}
        onTargetChange={(next) => {
          setTarget(next);
          if (next === NEW_TARGET) setChange("amount");
        }}
      />
      <div className={FULL_WIDTH_CLASS}>
        <ChoiceChips
          id="change"
          legend={t("change")}
          name="change"
          value={change}
          onChange={setChange}
          options={changes.map((value) => ({ value, label: t(`changes.${value}`) }))}
          layout="row"
          error={changeField.error}
        />
        {isNew ? <p className={HINT_CLASS}>{t("newIncomeHint")}</p> : null}
      </div>
      {change !== "end" || !isHydrated ? (
        <AmountField label={t("newAmount")} hint={t("incomeAmountHint")} />
      ) : null}
      <DateField name="effectiveDate" label={t("effectiveDate")} hint={t("effectiveDateHint")} />
    </>
  );
}
