"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";

import { AccountValidationError, isCalendarDate } from "../../domain/account";
import { readBalanceSide } from "../../domain/amount-syntax";
import { BalanceAssertionValidationError } from "../../domain/balance-assertion";
import type { EndedStatement } from "../../domain/bank-balance";
import { parseRealBalance, RealBalanceError } from "../../domain/batch-balance";
import { messageRef, type FeedbackKey } from "../../domain/message";
import { formatAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import {
  alignOpeningBalance,
  batchBalanceGap,
  type BatchBalanceCheck,
  canAlignOpeningBalance,
  getBatchBalanceCheck,
  ImportBatchWithoutMovementError,
  OpeningBalanceLockedError,
  recordBatchBalanceAssertion,
} from "../../ledger/import-checks";
import { ImportBatchNotFoundError } from "../../ledger/import-batch-lookup";
import {
  ImportBatchChangedError,
  ImportBatchUnverifiableError,
  undoImportBatch,
} from "../../ledger/import-undo";
import { TransactionValidationError } from "../../domain/transaction";
import { BalanceAssertionOnArchivedAccountError } from "../../ledger/balance-assertions";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { getTranslator } from "../translator";
import type { BalanceCheckState, BankBalanceState, UndoImportState } from "./import-form-data";

const MAX_BALANCE_TEXT_LENGTH = 100;

/**
 * The three sentences `describeGap` tells, as a plain function: the translator of a namespace has a
 * type that grows with every message of the app, and a call through it hits the compiler's depth limit.
 */
type GapTranslator = (
  key: "gapMatch" | "gapMore" | "gapLess",
  values: { date: string; amount: string },
) => string;

/** The translators, the locale and the error builders every action of this file starts from. */
async function loadActionContext(namespace: "imports.staged.balanceCheck" | "imports.staged.undo") {
  const [t, translate, locale] = await Promise.all([
    getTranslations(namespace),
    getTranslator(),
    getLocale(),
  ]);
  const failText = (message: string) => ({ status: "error", message }) as const;
  const fail = (key: FeedbackKey) => failText(translate(messageRef(key)));
  return { t, translate, locale, fail, failText };
}

/** The gap between the two balances, told in a sentence that names the date. */
function describeGap(
  t: GapTranslator,
  gap: number,
  values: { date: string; amount: string },
): string {
  if (gap === 0) return t("gapMatch", values);
  return t(gap > 0 ? "gapMore" : "gapLess", values);
}

const batchIdSchema = z.number().int().min(1);

const requestSchema = z.object({
  batchId: batchIdSchema,
  realBalanceText: z.string().max(MAX_BALANCE_TEXT_LENGTH),
});

/** Whether the batch is gone, or has no movement left, so no check can be made on it. */
function isBatchGone(error: unknown): boolean {
  return (
    error instanceof ImportBatchNotFoundError || error instanceof ImportBatchWithoutMovementError
  );
}

/** The date and the absolute gap, as the sentences of the check and the record name them. */
function gapValues(check: BatchBalanceCheck, gap: number, locale: string) {
  return {
    date: formatCalendarDate(check.endDate, locale),
    amount: formatAmount(Math.abs(gap), check.currency, locale),
  };
}

/**
 * Tells how far the balance Demain computes at the end of a recorded file is
 * from the real balance the user read in the bank. Nothing is written.
 */
export async function checkBatchBalanceAction(
  batchId: number,
  realBalanceText: string,
  side: string,
): Promise<BalanceCheckState> {
  await requireSession();
  const { t, translate, locale, fail } = await loadActionContext("imports.staged.balanceCheck");

  const parsed = requestSchema.safeParse({ batchId, realBalanceText });
  if (!parsed.success) return fail("balanceCheckFailed");
  const balanceSide = readBalanceSide(side);
  if (balanceSide === null) return fail("balanceSideInvalid");

  try {
    const check = withDatabase((db) => getBatchBalanceCheck(db, parsed.data.batchId));
    const realBalance = parseRealBalance(parsed.data.realBalanceText, check.currency, balanceSide);
    const gap = batchBalanceGap(check, realBalance);
    return { status: "gap", message: describeGap(t, gap, gapValues(check, gap, locale)) };
  } catch (error) {
    if (error instanceof RealBalanceError) {
      return { status: "error", message: translate(error.ref) };
    }
    if (isBatchGone(error)) return fail("importBatchGone");
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Balance check failed", error);
    return fail("balanceCheckFailed");
  }
}

/**
 * Records the real balance typed by the user as a balance assertion on the
 * account of a recorded file, dated on the end of the file. Nothing is
 * written when the text cannot be read exactly.
 */
export async function recordBatchBalanceAssertionAction(
  batchId: number,
  realBalanceText: string,
  side: string,
): Promise<BalanceCheckState> {
  await requireSession();
  const { t, translate, locale, fail } = await loadActionContext("imports.staged.balanceCheck");

  const parsed = requestSchema.safeParse({ batchId, realBalanceText });
  if (!parsed.success) return fail("balanceAssertionNotSaved");
  const balanceSide = readBalanceSide(side);
  if (balanceSide === null) return fail("balanceSideInvalid");

  try {
    const { check, realBalance } = withDatabase((db) => {
      const check = getBatchBalanceCheck(db, parsed.data.batchId);
      const realBalance = parseRealBalance(
        parsed.data.realBalanceText,
        check.currency,
        balanceSide,
      );
      recordBatchBalanceAssertion(db, check.batchId, realBalance);
      return { check, realBalance };
    });
    refreshData();
    const gap = batchBalanceGap(check, realBalance);
    const values = gapValues(check, gap, locale);
    return {
      status: "recorded",
      message: `${t("balanceAssertionRecorded", values)} ${describeGap(t, gap, values)}`,
    };
  } catch (error) {
    if (error instanceof RealBalanceError) {
      return { status: "error", message: translate(error.ref) };
    }
    if (error instanceof BalanceAssertionOnArchivedAccountError) {
      return fail("balanceAssertionOnArchivedAccount");
    }
    if (isBatchGone(error)) return fail("importBatchGone");
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Balance assertion from an import failed", error);
    return fail("balanceAssertionNotSaved");
  }
}

const bankBalanceSchema = z.strictObject({
  date: z.string().refine(isCalendarDate),
  amount: z.number().int(),
});

const statementSchema = z.strictObject({
  opening: bankBalanceSchema.nullable(),
  closing: bankBalanceSchema,
});

/** Tells how the account stands beside the balance the bank wrote in the file. Nothing is written. */
export async function checkBankBalanceAction(
  batchId: number,
  statement: EndedStatement,
): Promise<BankBalanceState> {
  await requireSession();
  const { t, locale, fail } = await loadActionContext("imports.staged.balanceCheck");

  const id = batchIdSchema.safeParse(batchId);
  const balances = statementSchema.safeParse(statement);
  if (!id.success || !balances.success) return fail("balanceCheckFailed");
  const { closing } = balances.data;

  try {
    const { check, gap, canAlign } = withDatabase((db) => {
      const check = getBatchBalanceCheck(db, id.data, closing.date);
      const gap = batchBalanceGap(check, closing.amount);
      return { check, gap, canAlign: canAlignOpeningBalance(db, id.data, balances.data) };
    });
    return {
      status: gap === 0 ? "match" : "gap",
      message: describeGap(t, gap, gapValues(check, gap, locale)),
      canAlign: gap !== 0 && canAlign,
    };
  } catch (error) {
    if (isBatchGone(error)) return fail("importBatchGone");
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Bank balance check failed", error);
    return fail("balanceCheckFailed");
  }
}

/**
 * Keeps the balance the bank wrote in the file. "record" makes it a balance assertion; "align"
 * also moves the opening balance of the account, so that it ends on that balance.
 */
export async function keepBankBalanceAction(
  batchId: number,
  statement: EndedStatement,
  how: "record" | "align",
): Promise<BalanceCheckState> {
  await requireSession();
  const { t, translate, locale, fail } = await loadActionContext("imports.staged.balanceCheck");

  const id = batchIdSchema.safeParse(batchId);
  const balances = statementSchema.safeParse(statement);
  if (!id.success || !balances.success) return fail("balanceAssertionNotSaved");
  const { date, amount } = balances.data.closing;

  try {
    const message = withDatabase((db) => {
      const values = { date: formatCalendarDate(date, locale) };
      if (how === "align") {
        const account = alignOpeningBalance(db, id.data, balances.data);
        return t("aligned", {
          ...values,
          openingDate: formatCalendarDate(account.openingDate, locale),
          opening: formatAmount(account.openingBalance, account.currency, locale),
        });
      }
      recordBatchBalanceAssertion(db, id.data, amount, date);
      return t("balanceAssertionRecorded", values);
    });
    refreshData();
    return { status: "recorded", message };
  } catch (error) {
    if (
      error instanceof BalanceAssertionValidationError ||
      error instanceof AccountValidationError
    ) {
      return { status: "error", message: translate(error.ref) };
    }
    if (error instanceof BalanceAssertionOnArchivedAccountError) {
      return fail("balanceAssertionOnArchivedAccount");
    }
    if (error instanceof OpeningBalanceLockedError) return fail("openingBalanceLocked");
    if (isBatchGone(error)) return fail("importBatchGone");
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Keeping the bank balance failed", error);
    return fail("balanceAssertionNotSaved");
  }
}

/**
 * Removes a recorded file as a whole. The ledger refuses, and removes nothing,
 * when the file changed since it was recorded, cannot be verified, or touches
 * an archived account.
 */
export async function undoImportBatchAction(batchId: number): Promise<UndoImportState> {
  await requireSession();
  const { t, fail } = await loadActionContext("imports.staged.undo");

  const parsed = batchIdSchema.safeParse(batchId);
  if (!parsed.success) return fail("importUndoFailed");

  try {
    const removed = withDatabase((db) => undoImportBatch(db, parsed.data));
    refreshData();
    return { status: "undone", message: t("done", { count: removed }) };
  } catch (error) {
    if (error instanceof ImportBatchNotFoundError) return fail("importBatchGone");
    if (error instanceof ImportBatchChangedError) return fail("importUndoChanged");
    if (error instanceof ImportBatchUnverifiableError) return fail("importUndoUnverifiable");
    if (error instanceof TransactionValidationError) {
      return fail("importUndoArchivedAccount");
    }
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Undoing an import failed", error);
    return fail("importUndoFailed");
  }
}
