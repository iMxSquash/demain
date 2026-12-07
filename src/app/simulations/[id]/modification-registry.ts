import type { ComponentType } from "react";
import type { z } from "zod";

import { isCalendarDate, type AccountKind } from "../../../domain/account";
import { messageRef, type MessageRef } from "../../../domain/message";
import { MODIFICATION_TYPES, type ModificationType } from "../../../domain/modification";
import {
  categoryBudgetChangeParameters,
  incomeChangeParameters,
  MAX_BUDGET_CHANGE_BP,
  MIN_BUDGET_CHANGE_BP,
  interestProjectionParameters,
  loanParameters,
  modificationLabelSchema,
  oneOffPurchaseParameters,
  savingsGoalParameters,
  subscriptionChangeParameters,
} from "../../../domain/modification-parameters";
import { formatAmount, formatEditableAmount } from "../../../domain/money";
import { formatTolerancePercent, percentToBasisPoints } from "../../../domain/planned-item";
import type { GoalOutcome } from "../../../domain/simulation";
import type { EstimateLine } from "../../../domain/variable-estimate";
import { formatCalendarDate, formatMonth } from "../../../i18n/dates";
import { formatSpending } from "../settings/estimate-rows";
import {
  activeAccount,
  amountField,
  BUDGET_DIRECTIONS,
  dateAfterToday,
  firstSavingsAccount,
  GOAL_MODES,
  INTEREST_FREQUENCIES,
  idOf,
  PRINCIPAL_ARRIVES,
  readLoanTerms,
  startMonths,
  text,
  type FormFields,
} from "./form-reading";
import {
  CategoryBudgetChangeFields,
  IncomeChangeFields,
  InterestProjectionFields,
  LifeEventFields,
  LoanFields,
  OneOffPurchaseFields,
  SavingsGoalFields,
  SubscriptionChangeFields,
} from "./modification-form";
import {
  isTargetOffered,
  NEW_TARGET,
  signedAmount,
  type PlannedItemLookup,
} from "./modification-targets";

// The forms of the modification types (DESIGN section 19). Each type issue adds one entry: its
// fields component, how the server reads its form, how a stored modification fills it, and its
// one-line summary. A type without an entry has no form yet: it is absent from "Add a
// modification" and its rows show no Edit.

export interface AccountLookup {
  id: number;
  name: string;
  kind: AccountKind;
  currency: string;
  archived: boolean;
}

export interface CategoryLookup {
  id: number;
  name: string;
  archived: boolean;
}

export interface FormLookups {
  accounts: readonly AccountLookup[];
  categories: readonly CategoryLookup[];
  /** Every planned item, cancelled and ended ones included, so that a stored target is named. */
  targets: readonly PlannedItemLookup[];
}

/** The typed text of each field, by its name. */
export type FormValues = Record<string, string>;

/**
 * What a savings goal does from today's balances and estimates (D8), as the form shows it: computed
 * by the server, since it runs the whole scenario. Incomplete while a field cannot be read.
 */
export type GoalPreview =
  | { kind: "incomplete" }
  | {
      kind: "result";
      status: GoalOutcome["status"];
      monthlyAmount: number;
      /** The transfers in the evaluated range, with their first and last dates. */
      transferCount: number;
      firstDate: string | null;
      lastDate: string | null;
      unplacedTotal: number;
      /** Of the source account: the transfers and what stays there. */
      currency: string;
      /** Of the savings account: the target amount. */
      savingsCurrency: string;
      sourceName: string;
      savingsName: string;
      /** Null in monthly mode. */
      targetAmount: number | null;
    };

/** The answer of a refused form. React resets the form after an action, so the typed values come back. */
export interface ModificationFormState {
  /** Set when the refusal is about one field; otherwise the notice is a toast and a line above Save. */
  field?: string;
  message: string;
  values: FormValues;
  /** The result of a savings goal, for the page without JavaScript. */
  goal?: GoalPreview;
}

/** A form refused on one of its fields. */
export interface FieldRefusal {
  ok: false;
  field: string;
  ref: MessageRef;
}

export type FormRead = { ok: true; parameters: unknown } | FieldRefusal;

/** The `simulations.editor` translator. */
export type EditorTranslate = (key: string, values?: Record<string, string | number>) => string;

export interface SummaryContext {
  accounts: ReadonlyMap<number, AccountLookup>;
  categories: ReadonlyMap<number, CategoryLookup>;
  targets: ReadonlyMap<number, PlannedItemLookup>;
  t: EditorTranslate;
  locale: string;
}

/** What the category budget form shows as the current estimate of the chosen line. */
export interface LineEstimates {
  lines: readonly EstimateLine[];
  /** The complete months of the window of each active account: 0 means not enough history. */
  monthsByAccount: Readonly<Record<number, number>>;
}

export interface FieldsProps {
  lookups: FormLookups;
  /** The targets offered depend on it. */
  today: string;
  /** The result of a savings goal for the values the form starts with. */
  goalPreview?: GoalPreview;
  /** Computes it again for the values typed, at the place of the goal in its scenario. */
  previewGoal?: (formData: FormData) => Promise<GoalPreview>;
  /** The estimate lines, for a category budget change. */
  estimates?: LineEstimates;
}

interface ModificationEntry {
  Fields: ComponentType<FieldsProps>;
  /** The values of a new form. */
  emptyValues(lookups: FormLookups, today: string): FormValues;
  /** The values of a stored modification whose parameters pass its schema. */
  valuesOf(parameters: unknown, lookups: FormLookups): FormValues;
  /** The parameters, read with the rule of the browser, then the schema of the type (D7). */
  read(formData: FormData, lookups: FormLookups, today: string): FormRead;
  /** One line in words, or null when the parameters or what they refer to cannot be read. */
  summary(parameters: unknown, context: SummaryContext): string | null;
}

/**
 * Null for "No category"; undefined when the chosen category is unknown. An archived one is kept:
 * the form offers it only when it is already stored, and it applies as any other (D6).
 */
function optionalCategory(
  formData: FormFields,
  name: string,
  { categories }: FormLookups,
): number | null | undefined {
  const typed = text(formData, name);
  if (typed === "") return null;
  const id = idOf(typed);
  return categories.find((category) => category.id === id)?.id;
}

function firstActiveAccount(accounts: readonly AccountLookup[]): string {
  return String(accounts.find((account) => !account.archived)?.id ?? "");
}

/** The first field the schema refuses, by the first key of its path. */
function schemaRead(schema: z.ZodType, parameters: unknown): FormRead {
  const parsed = schema.safeParse(parameters);
  if (parsed.success) return { ok: true, parameters: parsed.data };
  const field = parsed.error.issues[0]?.path[0];
  return {
    ok: false,
    field: typeof field === "string" ? field : "label",
    ref: messageRef("modificationParametersInvalid"),
  };
}

const oneOffPurchase: ModificationEntry = {
  Fields: OneOffPurchaseFields,
  emptyValues: ({ accounts }) => ({
    label: "",
    accountId: firstActiveAccount(accounts),
    date: "",
    amount: "",
    categoryId: "",
  }),
  valuesOf: (parameters, { accounts }) => {
    const { accountId, date, amount, categoryId } = oneOffPurchaseParameters.parse(parameters);
    const currency = accounts.find((account) => account.id === accountId)?.currency;
    return {
      accountId: String(accountId),
      date,
      amount: currency === undefined ? "" : formatEditableAmount(amount, currency),
      categoryId: categoryId === null ? "" : String(categoryId),
    };
  },
  read: (formData, lookups, today) => {
    const account = activeAccount(formData, "accountId", lookups.accounts);
    if (account === undefined)
      return { ok: false, field: "accountId", ref: messageRef("modificationAccountRequired") };
    const date = dateAfterToday(formData, "date", today);
    if (typeof date !== "string") return date;
    const amount = amountField(formData, "amount", account.currency);
    if (typeof amount !== "number") return amount;
    const categoryId = optionalCategory(formData, "categoryId", lookups);
    if (categoryId === undefined)
      return { ok: false, field: "categoryId", ref: messageRef("modificationCategoryRequired") };
    return schemaRead(oneOffPurchaseParameters, {
      accountId: account.id,
      date,
      amount,
      categoryId,
    });
  },
  summary: (parameters, { accounts, categories, t, locale }) => {
    const parsed = oneOffPurchaseParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { accountId, date, amount, categoryId } = parsed.data;
    const account = accounts.get(accountId);
    if (account === undefined) return null;
    const values = {
      // An outflow: the figure carries its sign once saved (DESIGN section 19).
      amount: formatAmount(-amount, account.currency, locale),
      date: formatCalendarDate(date, locale),
      account: account.name,
    };
    const category = categoryId === null ? undefined : categories.get(categoryId);
    return category === undefined
      ? t("oneOffPurchaseSummary", values)
      : t("oneOffPurchaseSummaryCategory", { ...values, category: category.name });
  },
};

type Target = z.infer<typeof subscriptionChangeParameters>["target"];

/**
 * The values of a target: an existing item, or a new one with its account and category. An item
 * since deleted, or no longer of the kind, has no option to show: the form starts on a new target.
 */
function targetValues(
  target: Target,
  kind: PlannedItemLookup["kind"],
  { accounts, targets }: FormLookups,
): FormValues {
  if (target.kind === "new")
    return {
      target: NEW_TARGET,
      accountId: String(target.accountId),
      categoryId: target.categoryId === null ? "" : String(target.categoryId),
    };
  const known = targets.some((item) => item.id === target.plannedItemId && item.kind === kind);
  return {
    target: known ? String(target.plannedItemId) : NEW_TARGET,
    accountId: firstActiveAccount(accounts),
    categoryId: "",
  };
}

/** The amounts of a target are in the currency of its item's account, or of the chosen one. */
function editableAmount(
  amount: number | undefined,
  target: Target,
  { accounts, targets }: FormLookups,
): string {
  const accountId =
    target.kind === "new"
      ? target.accountId
      : targets.find((item) => item.id === target.plannedItemId)?.accountId;
  const currency = accounts.find((account) => account.id === accountId)?.currency;
  return amount === undefined || currency === undefined
    ? ""
    : formatEditableAmount(amount, currency);
}

function emptyTargetValues(
  { accounts, targets }: FormLookups,
  kind: PlannedItemLookup["kind"],
  today: string,
): FormValues {
  const first = targets.find(
    (item) => item.kind === kind && isTargetOffered(item, today, accounts),
  );
  return {
    target: first === undefined ? NEW_TARGET : String(first.id),
    accountId: firstActiveAccount(accounts),
    categoryId: "",
  };
}

/**
 * The target of the form and the currency of its amounts. An existing one must be an offered item
 * of the kind: a stored target since ended or cancelled is shown on edit, and refused here, as an
 * archived account is. A new one reads its account and category; an existing one ignores them.
 */
function readTarget(
  formData: FormData,
  lookups: FormLookups,
  today: string,
  kind: PlannedItemLookup["kind"],
  missing: MessageRef,
): { ok: true; target: Target; currency: string } | FieldRefusal {
  const typed = text(formData, "target");
  if (typed === NEW_TARGET) {
    const account = activeAccount(formData, "accountId", lookups.accounts);
    if (account === undefined)
      return { ok: false, field: "accountId", ref: messageRef("modificationAccountRequired") };
    const categoryId = optionalCategory(formData, "categoryId", lookups);
    if (categoryId === undefined)
      return { ok: false, field: "categoryId", ref: messageRef("modificationCategoryRequired") };
    return {
      ok: true,
      target: { kind: "new", accountId: account.id, categoryId },
      currency: account.currency,
    };
  }
  const id = idOf(typed);
  const item = lookups.targets.find(
    (candidate) =>
      candidate.id === id &&
      candidate.kind === kind &&
      isTargetOffered(candidate, today, lookups.accounts),
  );
  const currency = lookups.accounts.find((account) => account.id === item?.accountId)?.currency;
  if (item === undefined || currency === undefined)
    return { ok: false, field: "target", ref: missing };
  return { ok: true, target: { kind: "existing", plannedItemId: item.id }, currency };
}

/**
 * The summary of a target: `line` words it with the name of the target and the currency of its
 * account; a new target then names where it is planned ("New subscription, ..., Current account,
 * Transport"). Null when the item or the account is unknown.
 */
function targetSummary(
  target: Target,
  newName: string,
  { accounts, categories, targets, t }: SummaryContext,
  line: (name: string, currency: string) => string,
): string | null {
  const item = target.kind === "existing" ? targets.get(target.plannedItemId) : undefined;
  const accountId = target.kind === "new" ? target.accountId : item?.accountId;
  const account = accountId === undefined ? undefined : accounts.get(accountId);
  if (account === undefined) return null;
  const summary = line(item?.name ?? newName, account.currency);
  if (target.kind === "existing") return summary;
  const category = target.categoryId === null ? undefined : categories.get(target.categoryId);
  return category === undefined
    ? t("summaryPlace", { summary, account: account.name })
    : t("summaryPlaceCategory", { summary, account: account.name, category: category.name });
}

const SUBSCRIPTION_MODES: readonly string[] = ["monthly", "yearly", "none"];

const subscriptionChange: ModificationEntry = {
  Fields: SubscriptionChangeFields,
  emptyValues: (lookups, today) => ({
    ...emptyTargetValues(lookups, "expense", today),
    mode: "monthly",
    amount: "",
    startDate: "",
  }),
  valuesOf: (parameters, lookups) => {
    const parsed = subscriptionChangeParameters.parse(parameters);
    return {
      ...targetValues(parsed.target, "expense", lookups),
      mode: parsed.mode,
      amount: editableAmount(
        parsed.mode === "none" ? undefined : parsed.amount,
        parsed.target,
        lookups,
      ),
      startDate: parsed.startDate,
    };
  },
  read: (formData, lookups, today) => {
    const target = readTarget(
      formData,
      lookups,
      today,
      "expense",
      messageRef("modificationSubscriptionRequired"),
    );
    if (!target.ok) return target;
    const mode = text(formData, "mode");
    if (!SUBSCRIPTION_MODES.includes(mode))
      return { ok: false, field: "mode", ref: messageRef("modificationParametersInvalid") };
    // None posts no amount: the field may still hold one, typed before the chip changed.
    const amount = mode === "none" ? undefined : amountField(formData, "amount", target.currency);
    if (typeof amount === "object") return amount;
    const startDate = dateAfterToday(formData, "startDate", today);
    if (typeof startDate !== "string") return startDate;
    return schemaRead(subscriptionChangeParameters, {
      target: target.target,
      mode,
      ...(amount === undefined ? {} : { amount }),
      startDate,
    });
  },
  summary: (parameters, context) => {
    const parsed = subscriptionChangeParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { data } = parsed;
    const date = formatCalendarDate(data.startDate, context.locale);
    return targetSummary(
      data.target,
      context.t("form.newSubscription"),
      context,
      (name, currency) =>
        data.mode === "none"
          ? context.t("subscriptionSummary.none", { target: name, date })
          : context.t(`subscriptionSummary.${data.mode}`, {
              target: name,
              date,
              amount: signedAmount(-data.amount, currency, context.locale),
            }),
    );
  },
};

const incomeChange: ModificationEntry = {
  Fields: IncomeChangeFields,
  emptyValues: (lookups, today) => ({
    ...emptyTargetValues(lookups, "income", today),
    change: "amount",
    amount: "",
    effectiveDate: "",
  }),
  valuesOf: (parameters, lookups) => {
    const { target, change, effectiveDate } = incomeChangeParameters.parse(parameters);
    const values = targetValues(target, "income", lookups);
    return {
      ...values,
      // A new income is never ended, so the chip that stays offered is chosen.
      change: values.target === NEW_TARGET ? "amount" : change.kind,
      amount: editableAmount(change.kind === "end" ? undefined : change.amount, target, lookups),
      effectiveDate,
    };
  },
  read: (formData, lookups, today) => {
    const target = readTarget(
      formData,
      lookups,
      today,
      "income",
      messageRef("modificationIncomeRequired"),
    );
    if (!target.ok) return target;
    const kind = text(formData, "change");
    let change: { kind: "end" } | { kind: "amount"; amount: number };
    if (kind === "end") {
      // An end has no meaning for a new income (D7): the form does not offer it.
      if (target.target.kind === "new")
        return { ok: false, field: "change", ref: messageRef("modificationIncomeEndNew") };
      change = { kind };
    } else if (kind === "amount") {
      const amount = amountField(formData, "amount", target.currency);
      if (typeof amount !== "number") return amount;
      change = { kind, amount };
    } else return { ok: false, field: "change", ref: messageRef("modificationParametersInvalid") };
    const effectiveDate = dateAfterToday(formData, "effectiveDate", today);
    if (typeof effectiveDate !== "string") return effectiveDate;
    return schemaRead(incomeChangeParameters, { target: target.target, change, effectiveDate });
  },
  summary: (parameters, context) => {
    const parsed = incomeChangeParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { target, change, effectiveDate } = parsed.data;
    const date = formatCalendarDate(effectiveDate, context.locale);
    return targetSummary(target, context.t("form.newIncome"), context, (name, currency) =>
      change.kind === "end"
        ? context.t("incomeSummary.end", { target: name, date })
        : context.t(target.kind === "new" ? "incomeSummary.new" : "incomeSummary.amount", {
            target: name,
            date,
            amount: signedAmount(change.amount, currency, context.locale),
          }),
    );
  },
};

const PERCENT_DECIMALS = 2;

/** A rate in basis points as the summaries show it: 490 is "4.90", formatted from its exact decimal. */
function formatPercentRate(basisPoints: number, locale: string): string {
  const format = new Intl.NumberFormat(locale, {
    minimumFractionDigits: PERCENT_DECIMALS,
    maximumFractionDigits: PERCENT_DECIMALS,
  });
  return format.format(`${basisPoints}E-${PERCENT_DECIMALS}` as `${number}`);
}

const loan: ModificationEntry = {
  Fields: LoanFields,
  emptyValues: ({ accounts }) => ({
    principal: "",
    months: "",
    annualRate: "",
    receivedOn: "",
    accountId: firstActiveAccount(accounts),
    categoryId: "",
    principalArrives: "",
    principalAccountId: firstActiveAccount(accounts),
  }),
  valuesOf: (parameters, { accounts }) => {
    const parsed = loanParameters.parse(parameters);
    const currency = accounts.find(({ id }) => id === parsed.paymentAccountId)?.currency;
    return {
      principal: currency === undefined ? "" : formatEditableAmount(parsed.principal, currency),
      months: String(parsed.months),
      annualRate: formatTolerancePercent(parsed.annualRateBp),
      receivedOn: parsed.receivedOn,
      accountId: String(parsed.paymentAccountId),
      categoryId: parsed.categoryId === null ? "" : String(parsed.categoryId),
      principalArrives: parsed.principalAccountId === null ? "" : PRINCIPAL_ARRIVES,
      principalAccountId: String(parsed.principalAccountId ?? parsed.paymentAccountId),
    };
  },
  read: (formData, lookups, today) => {
    const terms = readLoanTerms(formData, lookups.accounts, today);
    if (!terms.ok) return terms;
    const categoryId = optionalCategory(formData, "categoryId", lookups);
    if (categoryId === undefined)
      return { ok: false, field: "categoryId", ref: messageRef("modificationCategoryRequired") };
    // Unticked, the account that would receive the principal is ignored: instalments (D7).
    let principalAccountId: number | null = null;
    if (text(formData, "principalArrives") === PRINCIPAL_ARRIVES) {
      const account = activeAccount(formData, "principalAccountId", lookups.accounts);
      if (account === undefined)
        return {
          ok: false,
          field: "principalAccountId",
          ref: messageRef("modificationAccountRequired"),
        };
      principalAccountId = account.id;
    }
    const { principal, months, annualRateBp, receivedOn, paymentAccount } = terms;
    return schemaRead(loanParameters, {
      principal,
      months,
      annualRateBp,
      receivedOn,
      paymentAccountId: paymentAccount.id,
      principalAccountId,
      categoryId,
    });
  },
  summary: (parameters, { accounts, t, locale }) => {
    const parsed = loanParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { principal, months, annualRateBp, receivedOn, paymentAccountId } = parsed.data;
    const account = accounts.get(paymentAccountId);
    if (account === undefined) return null;
    return t("loanSummary", {
      principal: formatAmount(principal, account.currency, locale),
      months,
      rate: formatPercentRate(annualRateBp, locale),
      date: formatCalendarDate(receivedOn, locale),
      account: account.name,
    });
  },
};

/** The date of a goal that must fall on or after its first transfer, or a refusal on its field. */
function dateFromFirstTransfer(
  formData: FormData,
  name: string,
  firstTransferDate: string,
  ref: MessageRef,
): string | FieldRefusal {
  const date = text(formData, name);
  return isCalendarDate(date) && date >= firstTransferDate ? date : { ok: false, field: name, ref };
}

const savingsGoal: ModificationEntry = {
  Fields: SavingsGoalFields,
  emptyValues: ({ accounts }) => {
    const source = firstActiveAccount(accounts);
    return {
      sourceAccountId: source,
      savingsAccountId: firstSavingsAccount(accounts, source),
      firstTransferDate: "",
      mode: "monthly",
      amount: "",
      endDate: "",
      targetAmount: "",
      targetDate: "",
    };
  },
  valuesOf: (parameters, { accounts }) => {
    const { sourceAccountId, savingsAccountId, firstTransferDate, mode } =
      savingsGoalParameters.parse(parameters);
    const currencyOf = (accountId: number) => accounts.find(({ id }) => id === accountId)?.currency;
    const editable = (amount: number, currency: string | undefined) =>
      currency === undefined ? "" : formatEditableAmount(amount, currency);
    return {
      sourceAccountId: String(sourceAccountId),
      savingsAccountId: String(savingsAccountId),
      firstTransferDate,
      mode: mode.kind,
      amount: mode.kind === "monthly" ? editable(mode.amount, currencyOf(sourceAccountId)) : "",
      endDate: mode.kind === "monthly" ? (mode.endDate ?? "") : "",
      targetAmount:
        mode.kind === "target" ? editable(mode.targetAmount, currencyOf(savingsAccountId)) : "",
      targetDate: mode.kind === "target" ? mode.targetDate : "",
    };
  },
  read: (formData, { accounts }, today) => {
    const source = activeAccount(formData, "sourceAccountId", accounts);
    if (source === undefined)
      return {
        ok: false,
        field: "sourceAccountId",
        ref: messageRef("modificationAccountRequired"),
      };
    // The two rules the schema checks without naming a field, checked here on theirs.
    const savings = activeAccount(formData, "savingsAccountId", accounts);
    if (savings === undefined || savings.kind !== "savings" || savings.id === source.id)
      return {
        ok: false,
        field: "savingsAccountId",
        ref: messageRef("modificationSavingsAccountRequired"),
      };
    const firstTransferDate = dateAfterToday(formData, "firstTransferDate", today);
    if (typeof firstTransferDate !== "string") return firstTransferDate;
    const kind = text(formData, "mode");
    if (!(GOAL_MODES as readonly string[]).includes(kind))
      return { ok: false, field: "mode", ref: messageRef("modificationParametersInvalid") };
    let mode: z.infer<typeof savingsGoalParameters>["mode"];
    if (kind === "monthly") {
      // The other mode posts its fields too: they are ignored.
      const amount = amountField(formData, "amount", source.currency);
      if (typeof amount !== "number") return amount;
      const endDate =
        text(formData, "endDate") === ""
          ? null
          : dateFromFirstTransfer(
              formData,
              "endDate",
              firstTransferDate,
              messageRef("modificationEndDateBeforeFirstTransfer"),
            );
      if (typeof endDate === "object" && endDate !== null) return endDate;
      mode = { kind, amount, endDate };
    } else {
      const targetAmount = amountField(formData, "targetAmount", savings.currency);
      if (typeof targetAmount !== "number") return targetAmount;
      const targetDate = dateFromFirstTransfer(
        formData,
        "targetDate",
        firstTransferDate,
        messageRef("modificationTargetDateBeforeFirstTransfer"),
      );
      if (typeof targetDate !== "string") return targetDate;
      mode = { kind: "target", targetAmount, targetDate };
    }
    return schemaRead(savingsGoalParameters, {
      sourceAccountId: source.id,
      savingsAccountId: savings.id,
      firstTransferDate,
      mode,
    });
  },
  summary: (parameters, { accounts, t, locale }) => {
    const parsed = savingsGoalParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { sourceAccountId, savingsAccountId, firstTransferDate, mode } = parsed.data;
    const source = accounts.get(sourceAccountId);
    const savings = accounts.get(savingsAccountId);
    if (source === undefined || savings === undefined) return null;
    const values = {
      source: source.name,
      savings: savings.name,
      date: formatCalendarDate(firstTransferDate, locale),
    };
    if (mode.kind === "target")
      return t("goalSummary.target", {
        ...values,
        amount: formatAmount(mode.targetAmount, savings.currency, locale),
        targetDate: formatCalendarDate(mode.targetDate, locale),
      });
    const amount = formatAmount(mode.amount, source.currency, locale);
    return mode.endDate === null
      ? t("goalSummary.monthly", { ...values, amount })
      : t("goalSummary.monthlyUntil", {
          ...values,
          amount,
          endDate: formatCalendarDate(mode.endDate, locale),
        });
  },
};

const interestProjection: ModificationEntry = {
  Fields: InterestProjectionFields,
  emptyValues: ({ accounts }) => ({
    accountId: firstSavingsAccount(accounts, ""),
    annualRate: "",
    frequency: "monthly",
    startDate: "",
  }),
  valuesOf: (parameters) => {
    const { accountId, annualRateBp, frequency, startDate } =
      interestProjectionParameters.parse(parameters);
    return {
      accountId: String(accountId),
      annualRate: formatTolerancePercent(annualRateBp),
      frequency,
      startDate,
    };
  },
  read: (formData, { accounts }, today) => {
    const account = activeAccount(formData, "accountId", accounts);
    if (account === undefined || account.kind !== "savings")
      return {
        ok: false,
        field: "accountId",
        ref: messageRef("modificationInterestAccountRequired"),
      };
    const annualRateBp = percentToBasisPoints(text(formData, "annualRate"));
    if (annualRateBp === null)
      return { ok: false, field: "annualRate", ref: messageRef("modificationRateInvalid") };
    const frequency = text(formData, "frequency");
    if (!(INTEREST_FREQUENCIES as readonly string[]).includes(frequency))
      return { ok: false, field: "frequency", ref: messageRef("modificationParametersInvalid") };
    const startDate = dateAfterToday(formData, "startDate", today);
    if (typeof startDate !== "string") return startDate;
    return schemaRead(interestProjectionParameters, {
      accountId: account.id,
      annualRateBp,
      frequency,
      startDate,
    });
  },
  summary: (parameters, { accounts, t, locale }) => {
    const parsed = interestProjectionParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { accountId, annualRateBp, frequency, startDate } = parsed.data;
    const account = accounts.get(accountId);
    if (account === undefined) return null;
    return t(`interestSummary.${frequency}`, {
      rate: formatPercentRate(annualRateBp, locale),
      account: account.name,
      date: formatCalendarDate(startDate, locale),
    });
  },
};

type BudgetChange = z.infer<typeof categoryBudgetChangeParameters>["change"];

/** The change of a budget, read from the chosen chip; the fields of the other chip are ignored. */
function readBudgetChange(
  formData: FormData,
  currency: string,
): { ok: true; change: BudgetChange } | FieldRefusal {
  const kind = text(formData, "change");
  if (kind === "amount") {
    const monthlyAmount = amountField(formData, "monthlyAmount", currency, { allowZero: true });
    if (typeof monthlyAmount !== "number") return monthlyAmount;
    return { ok: true, change: { kind, monthlyAmount } };
  }
  if (kind !== "percent")
    return { ok: false, field: "change", ref: messageRef("modificationParametersInvalid") };
  const direction = text(formData, "direction");
  if (!(BUDGET_DIRECTIONS as readonly string[]).includes(direction))
    return { ok: false, field: "direction", ref: messageRef("modificationParametersInvalid") };
  const isLower = direction === "lower";
  const basisPoints = percentToBasisPoints(
    text(formData, "percent"),
    isLower ? -MIN_BUDGET_CHANGE_BP : MAX_BUDGET_CHANGE_BP,
  );
  if (basisPoints === null)
    return {
      ok: false,
      field: "percent",
      ref: messageRef(
        isLower ? "modificationPercentLowerInvalid" : "modificationPercentRaiseInvalid",
      ),
    };
  // 0 - 0 is +0, where -0 would be stored as a negative zero.
  return { ok: true, change: { kind, basisPoints: isLower ? 0 - basisPoints : basisPoints } };
}

const categoryBudgetChange: ModificationEntry = {
  Fields: CategoryBudgetChangeFields,
  emptyValues: ({ accounts, categories }, today) => ({
    accountId: firstActiveAccount(accounts),
    categoryId: String(categories.find((category) => !category.archived)?.id ?? ""),
    startMonth: today.slice(0, 7),
    change: "percent",
    direction: "lower",
    percent: "",
    monthlyAmount: "",
  }),
  valuesOf: (parameters, { accounts }) => {
    const { accountId, categoryId, startMonth, change } =
      categoryBudgetChangeParameters.parse(parameters);
    const currency = accounts.find(({ id }) => id === accountId)?.currency;
    return {
      accountId: String(accountId),
      categoryId: categoryId === null ? "" : String(categoryId),
      startMonth,
      change: change.kind,
      direction: change.kind === "percent" && change.basisPoints > 0 ? "raise" : "lower",
      percent:
        change.kind === "percent" ? formatTolerancePercent(Math.abs(change.basisPoints)) : "",
      monthlyAmount:
        change.kind === "amount" && currency !== undefined
          ? formatEditableAmount(change.monthlyAmount, currency)
          : "",
    };
  },
  read: (formData, lookups, today) => {
    const account = activeAccount(formData, "accountId", lookups.accounts);
    if (account === undefined)
      return { ok: false, field: "accountId", ref: messageRef("modificationAccountRequired") };
    // Null is the uncategorized line of the account (D1).
    const categoryId = optionalCategory(formData, "categoryId", lookups);
    if (categoryId === undefined)
      return { ok: false, field: "categoryId", ref: messageRef("modificationCategoryRequired") };
    const startMonth = text(formData, "startMonth");
    if (!startMonths(today).includes(startMonth))
      return { ok: false, field: "startMonth", ref: messageRef("modificationStartMonthInvalid") };
    const change = readBudgetChange(formData, account.currency);
    if (!change.ok) return change;
    return schemaRead(categoryBudgetChangeParameters, {
      accountId: account.id,
      categoryId,
      startMonth,
      change: change.change,
    });
  },
  summary: (parameters, { accounts, categories, t, locale }) => {
    const parsed = categoryBudgetChangeParameters.safeParse(parameters);
    if (!parsed.success) return null;
    const { accountId, categoryId, startMonth, change } = parsed.data;
    const account = accounts.get(accountId);
    const category =
      categoryId === null ? t("form.uncategorized") : categories.get(categoryId)?.name;
    if (account === undefined || category === undefined) return null;
    const values = { category, account: account.name, month: formatMonth(startMonth, locale) };
    if (change.kind === "amount")
      return t("budgetSummary.amount", {
        ...values,
        amount: formatSpending(change.monthlyAmount, account.currency, locale),
      });
    // Zero reads as Lower, as the form shows it on edit.
    return t(change.basisPoints > 0 ? "budgetSummary.raise" : "budgetSummary.lower", {
      ...values,
      percent: formatPercentRate(Math.abs(change.basisPoints), locale),
    });
  },
};

const lifeEvent: ModificationEntry = {
  Fields: LifeEventFields,
  emptyValues: () => ({}),
  valuesOf: () => ({}),
  read: () => ({ ok: true, parameters: {} }),
  // Its row counts its children instead (scenario-view).
  summary: () => null,
};

const MODIFICATION_FORMS: Partial<Record<ModificationType, ModificationEntry>> = {
  subscription_change: subscriptionChange,
  one_off_purchase: oneOffPurchase,
  loan,
  income_change: incomeChange,
  savings_goal: savingsGoal,
  interest_projection: interestProjection,
  category_budget_change: categoryBudgetChange,
  life_event: lifeEvent,
};

/** The entry of a type read from a URL or a stored row; undefined for a type without a form. */
export function formOf(type: string): ModificationEntry | undefined {
  return Object.hasOwn(MODIFICATION_FORMS, type)
    ? MODIFICATION_FORMS[type as ModificationType]
    : undefined;
}

/** The types whose form exists, in the order of DOMAIN. */
export const FORM_TYPES: readonly ModificationType[] = MODIFICATION_TYPES.filter(
  (type) => formOf(type) !== undefined,
);

/** The label first, as the form shows it, then the fields of the type. */
export function readModificationForm(
  entry: ModificationEntry,
  formData: FormData,
  lookups: FormLookups,
  today: string,
): { ok: true; label: string; parameters: unknown } | FieldRefusal {
  const label = modificationLabelSchema.safeParse(formData.get("label"));
  if (!label.success)
    return { ok: false, field: "label", ref: messageRef("modificationLabelInvalid") };
  const read = entry.read(formData, lookups, today);
  return read.ok ? { ok: true, label: label.data, parameters: read.parameters } : read;
}
