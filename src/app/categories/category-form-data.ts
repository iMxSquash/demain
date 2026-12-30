import { z } from "zod";

import { DEFAULT_CATEGORY_COLOR, DEFAULT_CATEGORY_ICON } from "../../domain/category";
import { messageRef, type Translate } from "../../domain/message";
import type { CategoryInput } from "../../ledger/categories";

export interface CategoryFormState {
  field?: "name" | "icon" | "color";
  message: string;
  /** What the user typed and chose: React resets the form after an action, so it is sent back. */
  name: string;
  icon: string;
  color: string;
}

export function readCategoryName(formData: FormData): string {
  const value = formData.get("name");
  return typeof value === "string" ? value : "";
}

function readOptionalKey(formData: FormData, name: "icon" | "color"): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** The posted icon key, undefined when there is none: the domain then gives the default icon. */
export function readCategoryIcon(formData: FormData): string | undefined {
  return readOptionalKey(formData, "icon");
}

/** The posted colour key, undefined when there is none: the domain then gives the default colour. */
export function readCategoryColor(formData: FormData): string | undefined {
  return readOptionalKey(formData, "color");
}

/**
 * What the category form posted: `input` for the ledger, where a missing icon or colour is left
 * out (the default on creation, the stored one on edit), and `typed` to send back on a refusal.
 */
export function readCategoryForm(formData: FormData): {
  input: CategoryInput;
  typed: { name: string; icon: string; color: string };
} {
  const name = readCategoryName(formData);
  const icon = readCategoryIcon(formData);
  const color = readCategoryColor(formData);
  return {
    input: {
      name,
      ...(icon === undefined ? {} : { icon }),
      ...(color === undefined ? {} : { color }),
    },
    typed: { name, icon: icon ?? DEFAULT_CATEGORY_ICON, color: color ?? DEFAULT_CATEGORY_COLOR },
  };
}

/** What the user typed in one row of the queue, with the rule suggestion. */
export interface CategorizeValues {
  categoryId: string;
  createRule: boolean;
  ruleOperator: string;
  ruleValue: string;
}

/** What the user said about one row of the to-categorize queue. */
export interface CategorizeState {
  message: string;
  /** The control the message is about, so that it is linked to that one. */
  field: "category" | "rule";
  /** Sent back for a refused rule: React resets the form after an action. */
  values?: CategorizeValues;
}

export function readCategorizeValues(formData: FormData): CategorizeValues {
  const text = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    categoryId: text("categoryId"),
    createRule: formData.get("createRule") !== null,
    ruleOperator: text("ruleOperator"),
    ruleValue: text("ruleValue"),
  };
}

export type ParsedCategoryChoice =
  { ok: true; categoryId: number } | { ok: false; message: string };

export function parseCategoryChoice(
  formData: FormData,
  translate: Translate,
): ParsedCategoryChoice {
  const raw = formData.get("categoryId");
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, message: translate(messageRef("categoryChoose")) };
  }
  const categoryId = Number(raw);
  if (!Number.isSafeInteger(categoryId)) {
    return { ok: false, message: translate(messageRef("categoryUnknown")) };
  }
  return { ok: true, categoryId };
}

/** What the bar of the queue posted, sent back after a refusal. */
export interface BulkCategorizeValues {
  categoryId: string;
  createRules: boolean;
}

export interface BulkCategorizeState {
  message: string;
  values: BulkCategorizeValues;
}

export function readBulkCategorizeValues(formData: FormData): BulkCategorizeValues {
  const categoryId = formData.get("categoryId");
  return {
    categoryId: typeof categoryId === "string" ? categoryId : "",
    createRules: formData.get("createRules") !== null,
  };
}

const selectedIdsSchema = z
  .array(z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().positive()))
  .min(1);

/** The ids posted by the bar; null when there is none or when one is not a positive whole number. */
export function parseSelectedIds(formData: FormData): number[] | null {
  const parsed = selectedIdsSchema.safeParse(formData.getAll("transactionId"));
  return parsed.success ? [...new Set(parsed.data)] : null;
}
