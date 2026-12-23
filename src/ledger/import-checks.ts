import { asc, eq } from "drizzle-orm";

import type { BankBalance } from "../domain/bank-balance";
import { lastMovementDate } from "../domain/batch-balance";
import { computeUnexplainedGap } from "../domain/balance-assertion";
import { readRuleLabel } from "../domain/categorization-rule";
import { proposeRules, type RuleProposal } from "../domain/import-rule-proposals";
import type { AppDatabase } from "../storage/database";
import { transactions } from "../storage/schema";
import { getAccount, updateAccount, type Account } from "./accounts";
import { getImportBatch } from "./import-batch-lookup";
import { createRule, listApplicableRules, setRuleCategory } from "./categorization-rules";
import {
  listAccountMovements,
  listBalanceAssertions,
  saveBalanceAssertion,
  type BalanceAssertion,
} from "./balance-assertions";

export class ImportBatchWithoutMovementError extends Error {
  constructor(id: number) {
    super(`Import batch ${id} has no movement left`);
    this.name = "ImportBatchWithoutMovementError";
  }
}

/** What Demain computes for the account of a file on the day the file ends. */
export interface BatchBalanceCheck {
  batchId: number;
  accountId: number;
  currency: string;
  /** End of that day, YYYY-MM-DD: the last movement of the file unless another date is asked. */
  endDate: string;
  /** Opening balance plus every movement of the account up to the end date, in minor units. */
  computedBalance: number;
}

/** Date of the last movement of a recorded file, YYYY-MM-DD. */
export function getBatchEndDate(db: AppDatabase, batchId: number): string {
  const endDate = lastMovementDate(
    db
      .select({ date: transactions.date })
      .from(transactions)
      .where(eq(transactions.importBatchId, batchId))
      .all()
      .map(({ date }) => date),
  );
  if (endDate === null) throw new ImportBatchWithoutMovementError(batchId);
  return endDate;
}

/** `date` is the day the bank gives its balance for, when that is not the last movement. */
export function getBatchBalanceCheck(
  db: AppDatabase,
  batchId: number,
  date?: string,
): BatchBalanceCheck {
  const batch = getImportBatch(db, batchId);
  const lastDate = getBatchEndDate(db, batchId);
  const endDate = date ?? lastDate;

  const account = getAccount(db, batch.accountId);
  const { computedBalance } = computeUnexplainedGap(
    account,
    listAccountMovements(db, account.id),
    // The amount only matters for the gap, which is taken from the real balance later.
    { date: endDate, amount: 0 },
  );
  return {
    batchId,
    accountId: account.id,
    currency: account.currency,
    endDate,
    computedBalance,
  };
}

/** Computed balance minus the real one: positive when Demain holds more than the bank. */
export function batchBalanceGap(check: BatchBalanceCheck, realBalance: number): number {
  return check.computedBalance - realBalance;
}

/**
 * Records the real balance read in the bank as a balance assertion dated on
 * the end of the file, or on `date`. The assertion rules are those of any other: the
 * account must be active and an assertion of the same day is replaced.
 */
export function recordBatchBalanceAssertion(
  db: AppDatabase,
  batchId: number,
  realBalance: number,
  date?: string,
): BalanceAssertion {
  const { accountId, endDate } = getBatchBalanceCheck(db, batchId, date);
  return saveBalanceAssertion(db, {
    accountId,
    date: endDate,
    amount: realBalance,
    note: null,
  });
}

/**
 * Whether the opening balance of an account may absorb a gap with the bank. A balance already
 * checked must be off by the same gap, as after a forgotten statement: otherwise the difference
 * came later, and it is something to explain.
 */
export function canAlignOpeningBalance(db: AppDatabase, accountId: number, gap: number): boolean {
  return (
    !getAccount(db, accountId).archived &&
    listBalanceAssertions(db, accountId).every((assertion) => assertion.gap === gap)
  );
}

export class OpeningBalanceLockedError extends Error {
  constructor(accountId: number) {
    super(`Account ${accountId} has a checked balance this gap does not explain, or is archived`);
    this.name = "OpeningBalanceLockedError";
  }
}

/**
 * Moves the opening balance of the account of a file so that the computed balance is the one the
 * bank gives, and records that balance as an assertion. The account opens no later than its first
 * movement: the history just imported starts from the new balance.
 */
export function alignOpeningBalance(db: AppDatabase, batchId: number, bank: BankBalance): Account {
  const check = getBatchBalanceCheck(db, batchId, bank.date);
  const { accountId } = check;
  return db.transaction(() => {
    const gap = batchBalanceGap(check, bank.amount);
    if (!canAlignOpeningBalance(db, accountId, gap)) throw new OpeningBalanceLockedError(accountId);
    const account = getAccount(db, accountId);
    const openingDate = listAccountMovements(db, accountId).reduce(
      (first, { date }) => (date < first ? date : first),
      account.openingDate,
    );
    const updated = updateAccount(db, accountId, {
      ...account,
      openingBalance: account.openingBalance - gap,
      openingDate,
    });
    saveBalanceAssertion(db, { accountId, date: bank.date, amount: bank.amount, note: null });
    return updated;
  });
}

function deriveRuleProposals(
  db: AppDatabase,
  batchId: number,
): { accountId: number; proposals: RuleProposal[] } {
  const batch = getImportBatch(db, batchId);

  const proposals = proposeRules({
    rows: db
      .select({
        label: transactions.label,
        kind: transactions.kind,
        categoryId: transactions.categoryId,
      })
      .from(transactions)
      .where(eq(transactions.importBatchId, batchId))
      .orderBy(asc(transactions.date), asc(transactions.id))
      .all(),
    rules: listApplicableRules(db),
    accountId: batch.accountId,
  });
  return { accountId: batch.accountId, proposals };
}

/**
 * Remembers the category the rows of a recorded file have for the given labels: an `equals` rule
 * per label, scoped to the account of the file. The rule of an earlier import of the same label
 * takes the new category. A label that a broader rule already answers is left to that rule.
 * Returns how many rules were written: all of them or none.
 */
export function rememberLabels(
  db: AppDatabase,
  batchId: number,
  labels: readonly string[],
): number {
  const { accountId, proposals } = deriveRuleProposals(db, batchId);
  const wanted = new Set(labels.map(readRuleLabel));
  let written = 0;
  // `db` is the one connection the transaction runs on, so createRule writes inside it (same as
  // undoImportBatch).
  db.transaction(() => {
    for (const { label, categoryId, shadowedBy } of proposals) {
      // The first category of a label wins: a second rule for it would never apply.
      if (!wanted.delete(label)) continue;
      if (shadowedBy === null) {
        createRule(db, { operator: "equals", value: label, accountId, categoryId });
      } else if (shadowedBy.operator === "equals" && shadowedBy.accountId === accountId) {
        setRuleCategory(db, shadowedBy.id, categoryId);
      } else {
        continue;
      }
      written += 1;
    }
  });
  return written;
}
