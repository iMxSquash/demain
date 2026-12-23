"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import {
  createContext,
  use,
  useActionState,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import { Amount, TextWithAmounts } from "../../../components/amount";
import { Button, buttonClass } from "../../../components/button";
import { Checkbox } from "../../../components/checkbox";
import { ChoiceChips } from "../../../components/choice-chips";
import { DatePicker } from "../../../components/date-picker";
import { EstimateBlock } from "../../../components/estimate-block";
import { Select } from "../../../components/select";
import { useIsHydrated } from "../../../components/use-is-hydrated";
import { isWholeNumberDraft } from "../../../domain/amount-syntax";
import { loanSchedule } from "../../../domain/loan";
import { MAX_LABEL_LENGTH } from "../../../domain/modification-label";
import { formatAmount } from "../../../domain/money";
import { isTolerancePercentDraft, versionInEffectAt } from "../../../domain/planned-item";
import { formatCalendarDate, formatMonth } from "../../../i18n/dates";
import { versionScheduleText } from "../../planned/planned-item-view";
import { AmountInput } from "../../amount-input";
import { DraftTextInput } from "../../draft-text-input";
import {
  CONTROL_CLASS,
  FIELD_LABEL_CLASS,
  FieldError,
  FORM_CLASS,
  FormField,
  FormRow,
} from "../../form-field";
import { useFocusFirstError } from "../../use-focus-first-error";
import { formatSpending } from "../settings/estimate-rows";
import {
  BUDGET_CHANGES,
  BUDGET_DIRECTIONS,
  firstSavingsAccount,
  formValuesOf,
  GOAL_MODES,
  INTEREST_FREQUENCIES,
  isRaisePercentDraft,
  PRINCIPAL_ARRIVES,
  readLoanTerms,
  startMonths,
} from "./form-reading";
import type {
  FieldsProps,
  FormValues,
  GoalPreview,
  LineEstimates,
  ModificationFormState,
} from "./modification-registry";
import {
  isTargetOffered,
  NEW_TARGET,
  signedAmount,
  type PlannedItemLookup,
} from "./modification-targets";

interface FieldContext {
  /** Unique per form: Next.js keeps the page left behind in the document, with the same fields. */
  formId: string;
  values: FormValues;
  /** The values typed since the last result, null until a field changes: what a result shows. */
  live: FormValues | null;
  state: ModificationFormState | null;
  /** Counts the results, so that a key remounts the native controls the form reset sent back. */
  resultCount: number;
}

const FieldContext = createContext<FieldContext>({
  formId: "",
  values: {},
  live: null,
  state: null,
  resultCount: 0,
});

/** What a field of a type form needs: its id, name, value after a refusal, error and remount key. */
function useField(name: string) {
  const { formId, values, state, resultCount } = use(FieldContext);
  return {
    key: `${name}-${resultCount}`,
    error: state?.field === name ? state.message : undefined,
    control: { id: `${formId}${name}`, name, defaultValue: values[name] ?? "" },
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
  const value = choice.resultCount === resultCount ? choice.value : posted;
  return [value, (next: string) => setChoice({ value: next, resultCount })] as const;
}

interface FormResult {
  state: ModificationFormState | null;
  resultCount: number;
}

// Across the two columns of `FormRow`.
const FULL_WIDTH_CLASS = "@min-[584px]:col-span-2";
// A live region is there from the first render: empty, it takes back the 20 px gap of its row.
const LIVE_REGION_CLASS = `${FULL_WIDTH_CLASS} empty:-mt-5`;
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
  /** Types that create no planned item name the label otherwise (DESIGN section 19). */
  labelHint?: string;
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
  labelHint,
  children,
}: ModificationFormProps) {
  const t = useTranslations("simulations.editor.form");
  // The count moves with the result in one update: a separate setState after the await would
  // commit first and remount the controls with the values from before the post.
  const [{ state, resultCount }, formAction, isPending] = useActionState(
    async (previous: FormResult, formData: FormData) => ({
      state: await action(previous.state, formData),
      resultCount: previous.resultCount + 1,
    }),
    { state: null, resultCount: 0 },
  );
  const formRef = useFocusFirstError(state);
  const formId = useId();
  const values = state?.values ?? initialValues;
  const [typed, setTyped] = useState<{ values: FormValues; resultCount: number } | null>(null);
  const live = typed?.resultCount === resultCount ? typed.values : null;
  const [change, setChange] = useState({ count: 0, resultCount: 0 });
  // Read once the change is committed: a choice can remount a control with its new value, or
  // show the fields of another mode, and neither fires a change event of its own.
  useLayoutEffect(() => {
    const form = formRef.current;
    if (change.count === 0 || form === null) return;
    setTyped({ values: formValuesOf(new FormData(form)), resultCount: change.resultCount });
  }, [change, formRef]);
  // Read from the state: this component renders the context, so `useField` would see the default.
  const labelError = state?.field === "label" ? state.message : undefined;
  const hasOwnField = state?.field !== undefined;

  return (
    <form
      ref={formRef}
      action={formAction}
      // The date picker and the Select notify their native input, so every change reaches here.
      onChange={() => setChange(({ count }) => ({ count: count + 1, resultCount }))}
      noValidate
      className={FORM_CLASS}
    >
      <FormRow>
        <FieldContext value={{ formId, values, live, state, resultCount }}>
          <div className={FULL_WIDTH_CLASS}>
            <FormField
              id={`${formId}label`}
              label={t("label")}
              hint={labelHint ?? t("labelHint")}
              error={labelError}
            >
              <input
                id={`${formId}label`}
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
      </FormRow>

      {state !== null && !hasOwnField ? <FieldError message={state.message} /> : null}

      {/* Cancel is a link: Enter in a field submits the first button of a form, which must be Save. */}
      <div className="flex flex-col gap-3 @min-[520px]:flex-row">
        <Button type="submit" pending={isPending} pendingLabel={pendingLabel}>
          {submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonClass("secondary")}>
          {t("cancel")}
        </Link>
      </div>
    </form>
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

/** An account and an optional category: an archived one shows only when it is the stored one. */
function AccountCategoryFields({
  lookups,
  accountLabel,
  categoryLabel,
}: Pick<FieldsProps, "lookups"> & { accountLabel?: string; categoryLabel?: string }) {
  const t = useTranslations("simulations.editor");
  const archivedName = (name: string) => t("archivedOption", { name });
  const account = useField("accountId");
  const category = useField("categoryId");

  return (
    <>
      <FormField
        id={account.control.id}
        label={accountLabel ?? t("form.account")}
        error={account.error}
      >
        <Select key={account.key} {...account.control}>
          {options(lookups.accounts, account.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <FormField
        id={category.control.id}
        label={categoryLabel ?? t("form.category")}
        optional
        error={category.error}
      >
        <Select key={category.key} {...category.control}>
          <option value="">{t("form.noCategory")}</option>
          {options(lookups.categories, category.control.defaultValue, archivedName)}
        </Select>
      </FormField>
    </>
  );
}

/** Account, date after today, amount without a sign and an optional category (D7). */
export function OneOffPurchaseFields({ lookups }: FieldsProps) {
  const t = useTranslations("simulations.editor.form");
  return (
    <>
      <AccountCategoryFields lookups={lookups} />
      <DateField name="date" label={t("date")} hint={t("dateHint")} />
      <AmountField label={t("amount")} hint={t("amountHint")} />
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
      (item) =>
        item.kind === kind &&
        (isTargetOffered(item, today, lookups.accounts) || String(item.id) === current),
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
  const isHydrated = useIsHydrated();
  const field = useField("target");
  const targetOptions = useTargetOptions({ lookups, today }, kind, field.control.defaultValue);

  return (
    <>
      <div className={FULL_WIDTH_CLASS}>
        <FormField id={field.control.id} label={label} error={field.error}>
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
      {target === NEW_TARGET || !isHydrated ? <AccountCategoryFields lookups={lookups} /> : null}
    </>
  );
}

function AmountField({
  name = "amount",
  label,
  hint,
}: {
  name?: string;
  label: string;
  hint: string;
}) {
  const amount = useField(name);
  return (
    <FormField id={amount.control.id} label={label} hint={hint} error={amount.error}>
      <AmountInput key={amount.key} {...amount.control} required />
    </FormField>
  );
}

function DateField({
  name,
  label,
  hint,
  optional = false,
}: {
  name: string;
  label: string;
  hint: string;
  optional?: boolean;
}) {
  const date = useField(name);
  return (
    <FormField
      id={date.control.id}
      label={label}
      hint={hint}
      optional={optional}
      error={date.error}
    >
      <DatePicker key={date.key} {...date.control} required={!optional} />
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
          key={modeField.key}
          id={modeField.control.id}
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
          key={changeField.key}
          id={changeField.control.id}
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

/** A field read with an exact syntax: the browser refuses a character the server would refuse. */
function DraftField({
  name,
  label,
  hint,
  isDraft,
  refusalMessage,
}: {
  name: string;
  label: string;
  hint: string;
  isDraft: (text: string) => boolean;
  refusalMessage: ComponentProps<typeof DraftTextInput>["refusalMessage"];
}) {
  const field = useField(name);
  return (
    <FormField id={field.control.id} label={label} hint={hint} error={field.error}>
      <DraftTextInput
        key={field.key}
        {...field.control}
        inputMode={refusalMessage === "wholeNumberCharacterRefused" ? "numeric" : "decimal"}
        isDraft={isDraft}
        refusalMessage={refusalMessage}
        required
        className={CONTROL_CLASS}
      />
    </FormField>
  );
}

const KV_TERM_CLASS = "pt-0.5 text-caption text-text-muted";

/**
 * The regular payment, computed from the fields alone (D4, rule 3) while they are typed: sharp,
 * since it becomes the amount of a real planned item (DESIGN section 19).
 */
function LoanPayment({ lookups, today }: FieldsProps) {
  const t = useTranslations("simulations.editor.form");
  const locale = useLocale();
  const { values, live } = use(FieldContext);
  const typed = live ?? values;
  const terms = readLoanTerms({ get: (name) => typed[name] ?? null }, lookups.accounts, today);
  const schedule = terms.ok
    ? loanSchedule(terms.principal, terms.months, terms.annualRateBp, terms.receivedOn)
    : [];
  const first = schedule[0];
  const last = schedule.at(-1);

  return (
    <div aria-live="polite" className={FULL_WIDTH_CLASS}>
      <p className={FIELD_LABEL_CLASS}>{t("regularPayment")}</p>
      {terms.ok && first !== undefined && last !== undefined ? (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 tabular-nums">
          <dt className={KV_TERM_CLASS}>{t("eachMonth")}</dt>
          <dd>
            <Amount>{formatAmount(first.amount, terms.paymentAccount.currency, locale)}</Amount>
          </dd>
          <dt className={KV_TERM_CLASS}>{t("payments")}</dt>
          <dd>
            {t("paymentsValue", {
              count: schedule.length,
              date: formatCalendarDate(first.date, locale),
            })}
          </dd>
          <dt className={KV_TERM_CLASS}>{t("lastPayment")}</dt>
          <dd>
            <Amount>{formatAmount(last.amount, terms.paymentAccount.currency, locale)}</Amount>
          </dd>
          <dt className={KV_TERM_CLASS}>{t("interestTotal")}</dt>
          <dd>
            <Amount>
              {formatAmount(
                schedule.reduce((total, { interest }) => total + interest, 0),
                terms.paymentAccount.currency,
                locale,
              )}
            </Amount>
          </dd>
        </dl>
      ) : (
        <p className="mt-2 text-text-muted">{t("paymentWaiting")}</p>
      )}
    </div>
  );
}

/** Principal, duration, rate, date received, paying account, category and receiving account (D7, type 3). */
export function LoanFields(props: FieldsProps) {
  const { lookups } = props;
  const t = useTranslations("simulations.editor");
  const isHydrated = useIsHydrated();
  const [arrives, setArrives] = useChoice("principalArrives");
  const arrivesField = useField("principalArrives");
  const receiving = useField("principalAccountId");
  const archivedName = (name: string) => t("archivedOption", { name });

  return (
    <>
      <AmountField name="principal" label={t("form.principal")} hint={t("form.principalHint")} />
      <DraftField
        name="months"
        label={t("form.months")}
        hint={t("form.monthsHint")}
        isDraft={isWholeNumberDraft}
        refusalMessage="wholeNumberCharacterRefused"
      />
      <DraftField
        name="annualRate"
        label={t("form.annualRate")}
        hint={t("form.annualRateHint")}
        isDraft={isTolerancePercentDraft}
        refusalMessage="percentCharacterRefused"
      />
      <DateField name="receivedOn" label={t("form.receivedOn")} hint={t("form.receivedOnHint")} />
      <AccountCategoryFields
        lookups={lookups}
        accountLabel={t("form.paidFrom")}
        categoryLabel={t("form.paymentsCategory")}
      />
      <div className={FULL_WIDTH_CLASS}>
        <Checkbox
          key={arrivesField.key}
          id={arrivesField.control.id}
          name="principalArrives"
          value={PRINCIPAL_ARRIVES}
          defaultChecked={arrivesField.control.defaultValue === PRINCIPAL_ARRIVES}
          onChange={(event) => setArrives(event.target.checked ? PRINCIPAL_ARRIVES : "")}
          aria-describedby={`${arrivesField.control.id}-hint`}
          label={t("form.principalArrives")}
        />
        <p id={`${arrivesField.control.id}-hint`} className="text-caption text-text-muted">
          {t("form.principalArrivesHint")}
        </p>
      </div>
      {/* Before the page is interactive the account is in the form; unticked, the server ignores it. */}
      {arrives === PRINCIPAL_ARRIVES || !isHydrated ? (
        <FormField
          id={receiving.control.id}
          label={t("form.receivingAccount")}
          error={receiving.error}
        >
          <Select key={receiving.key} {...receiving.control}>
            {options(lookups.accounts, receiving.control.defaultValue, archivedName)}
          </Select>
        </FormField>
      ) : null}
      <LoanPayment {...props} />
    </>
  );
}

/** A savings account, an annual rate, when it is credited and from when (D7, type 6). */
export function InterestProjectionFields({ lookups }: FieldsProps) {
  const t = useTranslations("simulations.editor");
  const account = useField("accountId");
  const [frequency, setFrequency] = useChoice("frequency");
  const frequencyField = useField("frequency");
  const archivedName = (name: string) => t("archivedOption", { name });
  const savingsAccounts = lookups.accounts.filter(({ kind }) => kind === "savings");

  return (
    <>
      <FormField id={account.control.id} label={t("form.savingsAccount")} error={account.error}>
        <Select key={account.key} {...account.control}>
          {options(savingsAccounts, account.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <DraftField
        name="annualRate"
        label={t("form.annualRate")}
        hint={t("form.annualRateHint")}
        isDraft={isTolerancePercentDraft}
        refusalMessage="percentCharacterRefused"
      />
      <div className={FULL_WIDTH_CLASS}>
        <ChoiceChips
          key={frequencyField.key}
          id={frequencyField.control.id}
          legend={t("form.credited")}
          name="frequency"
          value={frequency}
          onChange={setFrequency}
          options={INTEREST_FREQUENCIES.map((value) => ({
            value,
            label: t(`form.modes.${value}`),
          }))}
          layout="row"
          error={frequencyField.error}
        />
        <p className={HINT_CLASS}>{t("form.creditedHint")}</p>
      </div>
      <DateField name="startDate" label={t("form.startDate")} hint={t("form.dateHint")} />
      <p className={`${FULL_WIDTH_CLASS} text-caption text-text-muted`}>{t("form.interestHint")}</p>
    </>
  );
}

/** A label only: its children are added from the scenario page (DESIGN section 19). */
export function LifeEventFields() {
  const t = useTranslations("simulations.editor");

  return (
    <p className={`${FULL_WIDTH_CLASS} text-caption text-text-muted`}>{t("form.lifeEventHint")}</p>
  );
}

/**
 * The current estimate of the chosen line, a muted text and not an estimate block: it is what the
 * change starts from (DESIGN section 19). Nothing for an account that has no lines (archived).
 */
function CurrentEstimate({
  estimates,
  accounts,
}: {
  estimates: LineEstimates | undefined;
  accounts: FieldsProps["lookups"]["accounts"];
}) {
  const t = useTranslations("simulations.editor.form");
  const locale = useLocale();
  const { values, live } = use(FieldContext);
  const { accountId = "", categoryId = "" } = live ?? values;
  const months = estimates?.monthsByAccount[Number(accountId)];
  const currency = accounts.find(({ id }) => String(id) === accountId)?.currency;
  let text: string | null = null;
  if (estimates !== undefined && months !== undefined && currency !== undefined) {
    const line = estimates.lines.find(
      (candidate) =>
        String(candidate.accountId) === accountId &&
        String(candidate.categoryId ?? "") === categoryId,
    );
    if (line?.overridden === true)
      text = t("currentEstimateOverride", {
        amount: formatSpending(line.monthlySpending, currency, locale),
      });
    else if (months === 0) text = t("noEstimateHistory");
    // A line whose average is zero produces no estimate (D1).
    else if (line === undefined || line.averageSpending === 0) text = t("noEstimateSpending");
    else
      text = t("currentEstimate", {
        amount: formatSpending(line.averageSpending, currency, locale),
        count: line.monthsUsed,
      });
  }

  return (
    // Present from the first render, so that a change of account or category is announced.
    <p aria-live="polite" className={`${LIVE_REGION_CLASS} text-caption text-text-muted`}>
      {text === null || currency === undefined ? null : (
        <TextWithAmounts text={text} currency={currency} />
      )}
    </p>
  );
}

/** Lower or Raise next to the percent: native radios drawn as segments (DESIGN section 8). */
function DirectionField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const t = useTranslations("simulations.editor.form");
  const field = useField("direction");
  const errorId = `${field.control.id}-error`;
  // Only a tampered form is refused here: the error goes on the radio the focus moves to.
  const invalidValue = value === "raise" ? "raise" : "lower";

  return (
    <fieldset key={field.key} className="flex flex-col gap-1.5">
      <legend className={`mb-1.5 ${FIELD_LABEL_CLASS}`}>{t("direction")}</legend>
      <div className="segmented self-start [--n:2]">
        {BUDGET_DIRECTIONS.map((direction) => (
          <label key={direction}>
            <input
              type="radio"
              name="direction"
              value={direction}
              checked={value === direction}
              onChange={() => onChange(direction)}
              aria-describedby={field.error ? errorId : undefined}
              {...(field.error && direction === invalidValue ? { "aria-invalid": true } : {})}
            />
            {t(`directions.${direction}`)}
          </label>
        ))}
      </div>
      {field.error ? <FieldError id={errorId} message={field.error} /> : null}
    </fieldset>
  );
}

/** An estimate line, a start month, then a percent or a new monthly amount (D7, type 7). */
export function CategoryBudgetChangeFields({ lookups, today, estimates }: FieldsProps) {
  const t = useTranslations("simulations.editor.form");
  const editor = useTranslations("simulations.editor");
  const locale = useLocale();
  const isHydrated = useIsHydrated();
  const archivedName = (name: string) => editor("archivedOption", { name });
  const [change, setChange] = useChoice("change");
  const [direction, setDirection] = useChoice("direction");
  const account = useField("accountId");
  const category = useField("categoryId");
  const startMonth = useField("startMonth");
  const changeField = useField("change");
  const months = startMonths(today);
  // A stored month since passed starts on the month of today (owner, 7 Dec 2026).
  const month = months.includes(startMonth.control.defaultValue)
    ? startMonth.control.defaultValue
    : months[0];
  const isRaise = direction === "raise";

  return (
    <>
      <FormField id={account.control.id} label={t("account")} error={account.error}>
        <Select key={account.key} {...account.control}>
          {options(lookups.accounts, account.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <FormField id={category.control.id} label={t("category")} error={category.error}>
        <Select key={category.key} {...category.control}>
          {options(lookups.categories, category.control.defaultValue, archivedName)}
          <option value="">{t("uncategorized")}</option>
        </Select>
      </FormField>
      <CurrentEstimate estimates={estimates} accounts={lookups.accounts} />
      <FormField id={startMonth.control.id} label={t("startMonth")} error={startMonth.error}>
        <Select key={startMonth.key} {...startMonth.control} defaultValue={month}>
          {months.map((value) => (
            <option key={value} value={value}>
              {formatMonth(value, locale)}
            </option>
          ))}
        </Select>
      </FormField>
      <div className={FULL_WIDTH_CLASS}>
        <ChoiceChips
          key={changeField.key}
          id={changeField.control.id}
          legend={t("change")}
          name="change"
          value={change}
          onChange={setChange}
          options={BUDGET_CHANGES.map((value) => ({ value, label: t(`budgetChanges.${value}`) }))}
          layout="row"
          error={changeField.error}
        />
      </div>
      {/* Before the page is interactive both changes are in the form; the server reads the chosen one. */}
      {change === "percent" || !isHydrated ? (
        <>
          <DirectionField value={direction} onChange={setDirection} />
          <DraftField
            name="percent"
            label={t("percent")}
            hint={t("percentHint")}
            isDraft={isRaise ? isRaisePercentDraft : isTolerancePercentDraft}
            refusalMessage={isRaise ? "percentRaiseCharacterRefused" : "percentCharacterRefused"}
          />
        </>
      ) : null}
      {change === "amount" || !isHydrated ? (
        <AmountField
          name="monthlyAmount"
          label={t("newMonthlyAmount")}
          hint={t("monthlyAmountHint")}
        />
      ) : null}
    </>
  );
}

/** Waits for a pause in typing before the server runs the scenario again. */
const GOAL_PREVIEW_DELAY_MS = 400;
const INCOMPLETE: GoalPreview = { kind: "incomplete" };

/**
 * The result of the goal from the server: the one the page or the last post brought, then the one
 * for the values typed, fetched after a pause; an older answer that arrives late is dropped.
 */
function useGoalPreview({ goalPreview, previewGoal }: FieldsProps): GoalPreview {
  const { live, state, resultCount } = use(FieldContext);
  const [fetched, setFetched] = useState<{ preview: GoalPreview; resultCount: number } | null>(
    null,
  );
  const latest = useRef(0);
  // The label changes nothing in the result: typing it asks nothing of the server.
  const query =
    live === null
      ? null
      : JSON.stringify(Object.entries(live).filter(([name]) => name !== "label"));

  useEffect(() => {
    if (query === null || previewGoal === undefined) return;
    const request = ++latest.current;
    const timer = setTimeout(() => {
      const formData = new FormData();
      for (const [name, value] of JSON.parse(query) as [string, string][])
        formData.set(name, value);
      previewGoal(formData).then(
        (preview) => {
          if (request === latest.current) setFetched({ preview, resultCount });
        },
        // The previous result stays: the next change asks again.
        (error: unknown) => console.error("Savings goal preview failed", error),
      );
    }, GOAL_PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query, previewGoal, resultCount]);

  if (fetched?.resultCount === resultCount) return fetched.preview;
  return state?.goal ?? goalPreview ?? INCOMPLETE;
}

type GoalResultData = Extract<GoalPreview, { kind: "result" }>;

/** What the result block says for a result of the current mode (DESIGN section 19). */
function GoalResultBlock({ result, mode }: { result: GoalResultData; mode: string }) {
  const t = useTranslations("simulations.editor.form");
  const locale = useLocale();
  const format = (minorUnits: number) => formatAmount(minorUnits, result.currency, locale);
  const withAmounts = (text: string) => <TextWithAmounts text={text} currency={result.currency} />;
  const dateOf = (date: string | null) => (date === null ? "" : formatCalendarDate(date, locale));
  const transfers = t("goalTransfers", {
    count: result.transferCount,
    first: dateOf(result.firstDate),
    last: dateOf(result.lastDate),
  });
  if (mode === "monthly")
    return (
      <EstimateBlock title={t("goalLeftOver")} figure={withAmounts(format(result.unplacedTotal))}>
        <p>
          {t("goalLeftOverText", {
            transfers,
            savings: result.savingsName,
            source: result.sourceName,
          })}
        </p>
      </EstimateBlock>
    );
  if (result.status === "unreachable")
    return (
      <EstimateBlock title={t("goalNeeded")}>
        <p>
          <TextWithAmounts
            text={t("goalUnreachable", {
              savings: result.savingsName,
              amount: formatAmount(result.targetAmount ?? 0, result.savingsCurrency, locale),
            })}
            currency={result.savingsCurrency}
          />
        </p>
      </EstimateBlock>
    );
  if (result.status !== "reached")
    return (
      <EstimateBlock title={t("goalNeeded")}>
        <p>{t("goalAlreadyReached")}</p>
      </EstimateBlock>
    );
  return (
    <EstimateBlock
      title={t("goalNeeded")}
      figure={withAmounts(t("perMonth", { amount: format(result.monthlyAmount) }))}
    >
      <p>{transfers}</p>
      {result.unplacedTotal > 0 ? (
        <p>
          {withAmounts(
            t("goalUnplaced", { amount: format(result.unplacedTotal), source: result.sourceName }),
          )}
        </p>
      ) : null}
    </EstimateBlock>
  );
}

/**
 * The result, an estimate from today's balances and estimates (DESIGN sections 19 and
 * 29), in a polite live region. Target mode: the monthly amount needed, or why there is none, or a
 * sentence while a field is missing. Monthly mode: only the surplus left in the source account.
 */
function GoalResult({ preview, mode }: { preview: GoalPreview; mode: string }) {
  const t = useTranslations("simulations.editor.form");
  // An answer for the other mode is no answer for this one.
  const result =
    preview.kind === "result" && (preview.targetAmount === null) === (mode === "monthly")
      ? preview
      : null;
  let content: ReactNode = null;
  if (result !== null && (mode === "target" || result.unplacedTotal > 0))
    content = <GoalResultBlock result={result} mode={mode} />;
  else if (mode === "target") content = <p className="text-text-muted">{t("goalWaiting")}</p>;

  return (
    <div aria-live="polite" className={LIVE_REGION_CLASS}>
      {content}
    </div>
  );
}

/** Source and savings accounts, first transfer, then a monthly amount or a target (D7, type 5). */
export function SavingsGoalFields(props: FieldsProps) {
  const { lookups } = props;
  const t = useTranslations("simulations.editor");
  const isHydrated = useIsHydrated();
  const archivedName = (name: string) => t("archivedOption", { name });
  const [source, setSource] = useChoice("sourceAccountId");
  const [savings, setSavings] = useChoice("savingsAccountId");
  const [mode, setMode] = useChoice("mode");
  const sourceField = useField("sourceAccountId");
  const savingsField = useField("savingsAccountId");
  const modeField = useField("mode");
  const preview = useGoalPreview(props);
  // The source account is never offered as the savings account (DESIGN section 19).
  const savingsAccounts = lookups.accounts.filter(
    (account) => account.kind === "savings" && String(account.id) !== source,
  );

  return (
    <>
      <FormField id={sourceField.control.id} label={t("form.from")} error={sourceField.error}>
        <Select
          key={sourceField.key}
          {...sourceField.control}
          onChange={(event) => {
            const next = event.target.value;
            setSource(next);
            if (next === savings) setSavings(firstSavingsAccount(lookups.accounts, next));
          }}
        >
          {options(lookups.accounts, sourceField.control.defaultValue, archivedName)}
        </Select>
      </FormField>
      <FormField
        id={savingsField.control.id}
        label={t("form.toSavings")}
        hint={t("form.toSavingsHint")}
        error={savingsField.error}
      >
        {/* Remounted when the source changes, so that it starts on an account it still offers. */}
        <Select
          key={`${savingsField.key}-${source}`}
          id={savingsField.control.id}
          name="savingsAccountId"
          defaultValue={savings}
          onChange={(event) => setSavings(event.target.value)}
        >
          {options(savingsAccounts, savings, archivedName)}
        </Select>
      </FormField>
      <div className={FULL_WIDTH_CLASS}>
        <DateField
          name="firstTransferDate"
          label={t("form.firstTransfer")}
          hint={t("form.firstTransferHint")}
        />
      </div>
      <div className={FULL_WIDTH_CLASS}>
        <ChoiceChips
          key={modeField.key}
          id={modeField.control.id}
          legend={t("form.goal")}
          name="mode"
          value={mode}
          onChange={setMode}
          options={GOAL_MODES.map((value) => ({ value, label: t(`form.goalModes.${value}`) }))}
          layout="row"
          error={modeField.error}
        />
      </div>
      {/* Before the page is interactive both modes are in the form; the server reads the chosen one. */}
      {mode === "monthly" || !isHydrated ? (
        <>
          <AmountField label={t("form.amountPerMonth")} hint={t("form.goalAmountHint")} />
          <DateField
            name="endDate"
            label={t("form.endDate")}
            hint={t("form.endDateHint")}
            optional
          />
        </>
      ) : null}
      {mode === "target" || !isHydrated ? (
        <>
          <AmountField
            name="targetAmount"
            label={t("form.targetAmount")}
            hint={t("form.targetAmountHint")}
          />
          <DateField
            name="targetDate"
            label={t("form.targetDate")}
            hint={t("form.targetDateHint")}
          />
        </>
      ) : null}
      <GoalResult preview={preview} mode={mode} />
    </>
  );
}
