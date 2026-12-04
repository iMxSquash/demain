import type { ComponentType } from "react";
import type { z } from "zod";

import { parseUnsignedAmount } from "../../../domain/amount-syntax";
import { messageRef, type MessageRef } from "../../../domain/message";
import { MODIFICATION_TYPES, type ModificationType } from "../../../domain/modification";
import {
  modificationLabelSchema,
  oneOffPurchaseParameters,
} from "../../../domain/modification-parameters";
import { formatAmount, formatEditableAmount, MoneyParseError } from "../../../domain/money";
import { formatCalendarDate } from "../../../i18n/dates";
import { OneOffPurchaseFields } from "./modification-form";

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
  t: EditorTranslate;
  locale: string;
}

export interface FieldsProps {
  lookups: FormLookups;
}

interface ModificationEntry {
  Fields: ComponentType<FieldsProps>;
  /** The values of a new form. */
  emptyValues(lookups: FormLookups): FormValues;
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

function amountOf(typed: string, currency: string): number | MessageRef {
  try {
    const amount = parseUnsignedAmount(typed, currency);
    return amount > 0 ? amount : messageRef("modificationAmountPositive");
  } catch (error) {
    if (error instanceof MoneyParseError) return error.ref;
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
    accountId: String(accounts.find((account) => !account.archived)?.id ?? ""),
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
    const date = text(formData, "date");
    if (!oneOffPurchaseParameters.shape.date.safeParse(date).success || date <= today)
      return { ok: false, field: "date", ref: messageRef("modificationDateNotAfterToday") };
    const amount = amountOf(text(formData, "amount"), account.currency);
    if (typeof amount !== "number") return { ok: false, field: "amount", ref: amount };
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

const MODIFICATION_FORMS: Partial<Record<ModificationType, ModificationEntry>> = {
  one_off_purchase: oneOffPurchase,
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
