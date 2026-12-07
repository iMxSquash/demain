import type { ComponentType } from "react";
import type { z } from "zod";

import { isCalendarDate } from "../../../domain/account";
import { parseUnsignedAmount } from "../../../domain/amount-syntax";
import { messageRef, type MessageRef } from "../../../domain/message";
import { MODIFICATION_TYPES, type ModificationType } from "../../../domain/modification";
import {
  incomeChangeParameters,
  modificationLabelSchema,
  oneOffPurchaseParameters,
  subscriptionChangeParameters,
} from "../../../domain/modification-parameters";
import { formatAmount, formatEditableAmount, MoneyParseError } from "../../../domain/money";
import { formatCalendarDate } from "../../../i18n/dates";
import {
  IncomeChangeFields,
  OneOffPurchaseFields,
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

/** The answer of a refused form. React resets the form after an action, so the typed values come back. */
export interface ModificationFormState {
  /** Set when the refusal is about one field; otherwise the notice is a toast and a line above Save. */
  field?: string;
  message: string;
  values: FormValues;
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

export interface FieldsProps {
  lookups: FormLookups;
  /** The targets offered depend on it. */
  today: string;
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

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** A positive integer id typed in a field, or null. */
function idOf(value: string): number | null {
  return /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value)
    : null;
}

function activeAccount(formData: FormData, name: string, { accounts }: FormLookups) {
  const id = idOf(text(formData, name));
  return accounts.find((account) => account.id === id && !account.archived);
}

/**
 * Null for "No category"; undefined when the chosen category is unknown. An archived one is kept:
 * the form offers it only when it is already stored, and it applies as any other (D6).
 */
function optionalCategory(
  formData: FormData,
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

/** The date typed in a field, refused unless after today (D7). */
function dateAfterToday(formData: FormData, name: string, today: string): string | FieldRefusal {
  const date = text(formData, name);
  return isCalendarDate(date) && date > today
    ? date
    : { ok: false, field: name, ref: messageRef("modificationDateNotAfterToday") };
}

/** The amount field, without a sign, in minor units of the currency, refused unless above zero. */
function amountField(formData: FormData, currency: string): number | FieldRefusal {
  const refused = (ref: MessageRef): FieldRefusal => ({ ok: false, field: "amount", ref });
  try {
    const amount = parseUnsignedAmount(text(formData, "amount"), currency);
    return amount > 0 ? amount : refused(messageRef("modificationAmountPositive"));
  } catch (error) {
    if (error instanceof MoneyParseError) return refused(error.ref);
    throw error;
  }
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
    const account = activeAccount(formData, "accountId", lookups);
    if (account === undefined)
      return { ok: false, field: "accountId", ref: messageRef("modificationAccountRequired") };
    const date = dateAfterToday(formData, "date", today);
    if (typeof date !== "string") return date;
    const amount = amountField(formData, account.currency);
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
    const account = activeAccount(formData, "accountId", lookups);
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
    const amount = mode === "none" ? undefined : amountField(formData, target.currency);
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
      const amount = amountField(formData, target.currency);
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

const MODIFICATION_FORMS: Partial<Record<ModificationType, ModificationEntry>> = {
  subscription_change: subscriptionChange,
  one_off_purchase: oneOffPurchase,
  income_change: incomeChange,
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
