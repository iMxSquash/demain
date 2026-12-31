import { and, asc, eq, getTableColumns, max } from "drizzle-orm";

import { validateRuleValue, type CategorizationRule } from "../domain/categorization-rule";
import { proposeRules, type ProposalRow } from "../domain/import-rule-proposals";
import type { AppDatabase } from "../storage/database";
import { categories, categorizationRules } from "../storage/schema";
import { getAccount } from "./accounts";
import { getCategory } from "./categories";

export class RuleNotFoundError extends Error {
  constructor(id: number) {
    super(`Categorization rule ${id} does not exist`);
    this.name = "RuleNotFoundError";
  }
}

type RuleReader = Pick<AppDatabase, "select">;

export interface NewRule {
  operator: CategorizationRule["operator"];
  value: string;
  accountId?: number | null;
  categoryId: number;
}

/** Rules in evaluation order. */
export function listRules(db: RuleReader): CategorizationRule[] {
  return db.select().from(categorizationRules).orderBy(asc(categorizationRules.priority)).all();
}

/** Throws `RuleNotFoundError`. */
export function getRule(db: RuleReader, id: number): CategorizationRule {
  const rule = db.select().from(categorizationRules).where(eq(categorizationRules.id, id)).get();
  if (rule === undefined) throw new RuleNotFoundError(id);
  return rule;
}

/**
 * The rules an import can apply. A rule pointing to an archived category is
 * kept but skipped: an archived category is never newly assigned.
 */
export function listApplicableRules(db: RuleReader): CategorizationRule[] {
  return db
    .select(getTableColumns(categorizationRules))
    .from(categorizationRules)
    .innerJoin(
      categories,
      and(eq(categories.id, categorizationRules.categoryId), eq(categories.archived, false)),
    )
    .orderBy(asc(categorizationRules.priority))
    .all();
}

/** The caller has validated the value and checked that the category and account exist. */
export function insertRule(
  writer: Pick<AppDatabase, "select" | "insert">,
  rule: Omit<CategorizationRule, "id" | "priority">,
): CategorizationRule {
  const last = writer
    .select({ priority: max(categorizationRules.priority) })
    .from(categorizationRules)
    .get();
  return writer
    .insert(categorizationRules)
    .values({ ...rule, priority: (last?.priority ?? 0) + 1 })
    .returning()
    .get();
}

/** The checks of a new and of an edited rule. */
function validateRule(
  db: AppDatabase,
  input: NewRule,
): Omit<CategorizationRule, "id" | "priority"> {
  const value = validateRuleValue(input.value);
  const accountId = input.accountId ?? null;
  getCategory(db, input.categoryId);
  if (accountId !== null) getAccount(db, accountId);

  return { operator: input.operator, value, accountId, categoryId: input.categoryId };
}

export function createRule(db: AppDatabase, input: NewRule): CategorizationRule {
  return insertRule(db, validateRule(db, input));
}

/** Replaces the condition, the account and the category of a rule, which keeps its place in the order. */
export function updateRule(db: AppDatabase, id: number, input: NewRule): CategorizationRule {
  const updated = db
    .update(categorizationRules)
    .set(validateRule(db, input))
    .where(eq(categorizationRules.id, id))
    .returning()
    .get();
  if (updated === undefined) throw new RuleNotFoundError(id);
  return updated;
}

/** Swaps the rule with its neighbour; the first rule cannot go up, nor the last go down. */
export function moveRule(db: AppDatabase, id: number, direction: "up" | "down"): void {
  db.transaction((tx) => {
    const rules = listRules(tx);
    const index = rules.findIndex((candidate) => candidate.id === id);
    const rule = rules[index];
    if (rule === undefined) throw new RuleNotFoundError(id);
    const neighbour = rules[direction === "up" ? index - 1 : index + 1];
    if (neighbour === undefined) return;

    tx.update(categorizationRules)
      .set({ priority: neighbour.priority })
      .where(eq(categorizationRules.id, rule.id))
      .run();
    tx.update(categorizationRules)
      .set({ priority: rule.priority })
      .where(eq(categorizationRules.id, neighbour.id))
      .run();
  });
}

/** Gives a rule another category and keeps its place in the order. */
export function setRuleCategory(db: AppDatabase, id: number, categoryId: number): void {
  getCategory(db, categoryId);
  db.update(categorizationRules).set({ categoryId }).where(eq(categorizationRules.id, id)).run();
}

/**
 * Writes what the rows teach: an `equals` rule per label, for this account. An `equals` rule of the
 * account on the same label takes the new category; a label a broader rule answers is left to it.
 * Returns how many rules were written. The caller opens the transaction.
 */
export function rememberCategories(
  db: AppDatabase,
  {
    rows,
    accountId,
    labels,
  }: {
    rows: readonly ProposalRow[];
    accountId: number;
    /** Only these labels, as `readRuleLabel` reads them; every label when it is left out. */
    labels?: ReadonlySet<string>;
  },
): number {
  const seen = new Set<string>();
  let written = 0;
  for (const proposal of proposeRules({ rows, rules: listApplicableRules(db), accountId })) {
    const { label, categoryId, shadowedBy } = proposal;
    // The first category of a label wins: a second rule for it would never apply.
    if (seen.has(label) || labels?.has(label) === false) continue;
    seen.add(label);
    if (shadowedBy === null) {
      createRule(db, { operator: "equals", value: label, accountId, categoryId });
    } else if (shadowedBy.operator === "equals" && shadowedBy.accountId === accountId) {
      setRuleCategory(db, shadowedBy.id, categoryId);
    } else {
      continue;
    }
    written += 1;
  }
  return written;
}

/** A rule carries no history, unlike a category: deleting it changes nothing already categorized. */
export function deleteRule(db: AppDatabase, id: number): void {
  const deleted = db
    .delete(categorizationRules)
    .where(eq(categorizationRules.id, id))
    .returning()
    .get();
  if (deleted === undefined) throw new RuleNotFoundError(id);
}
