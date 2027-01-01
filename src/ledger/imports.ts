import { and, asc, between, desc, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";

import { CSV_DATE_FORMATS, CSV_DELIMITERS, type CsvMapping } from "../domain/import-csv";
import type { AssertionMovement } from "../domain/balance-assertion";
import { addDays } from "../domain/calendar-date";
import { assertCategoryAssignable } from "../domain/category";
import { findMatchingRule, type CategorizationRule } from "../domain/categorization-rule";
import {
  checkRowDetails,
  signedAmountForType,
  type DetailsProblem,
  withDefaultSavingsAccount,
  type RowDetails,
} from "../domain/import-draft";
import { transferReferenceOf } from "../domain/bank-label";
import {
  fingerprintRows,
  isKnownMovement,
  normalizeLabel,
  type FingerprintedRow,
  type ImportedRow,
  type KnownKeys,
} from "../domain/import-row";
import {
  checkSavingsAccount,
  compareDates,
  planSavingsTransfers,
  type SavingsMovement,
  type SavingsPlanIssue,
  type SavingsTransfer,
} from "../domain/import-savings";
import { messageRef, type MessageRef } from "../domain/message";
import { withoutMovements, type OverflowAccount } from "../domain/overflow";
import {
  findEnteredPayments,
  savingsRowTransaction,
  type MatchTransaction,
} from "../domain/planned-matching";
import {
  buildTransferLegs,
  ceilingWarningFor,
  TransactionValidationError,
  validateTransactionInput,
  type TransferLeg,
  type ValidTransactionInput,
} from "../domain/transaction";
import { dateRangeOf } from "../domain/recurrence";
import {
  findRecordedSides,
  findTransferMatches,
  MAX_TRANSFER_DELAY_DAYS,
  type TransferSide,
} from "../domain/transfer-matching";
import type { AppDatabase } from "../storage/database";
import { importBatches, transactions } from "../storage/schema";
import {
  getAccount,
  getAccountBalance,
  listAccounts,
  listOverflowAccounts,
  type Account,
} from "./accounts";
import { keepBatchDigests, recordBatchDigest } from "./batch-digest";
import { CategoryNotFoundError, getCategory } from "./categories";
import { listApplicableRules } from "./categorization-rules";
import {
  applyImportMatches,
  listEnteredPayments,
  NO_MATCHES,
  replaceEnteredPayment,
  replaceEnteredTransfer,
} from "./planned-matching";
import { insertTransferLegs, type LegImportColumns } from "./transactions";
import { listTransferCandidates, type TransferLink } from "./transfer-links";

export type ImportBatch = typeof importBatches.$inferSelect;

export type ImportFormat = ImportBatch["format"];

/** The formats of an imported file: `bank` is a sync, which no file holds. */
export type FileFormat = Exclude<ImportFormat, "bank">;

// Keeps each query under SQLite's limit on bound variables.
const KEY_CHUNK_SIZE = 500;
// 11 bound columns per row: 100 rows stay far below SQLite's variable limit.
const INSERT_CHUNK_SIZE = 100;

const column = z.number().int().min(0);

export const csvMappingSchema: z.ZodType<CsvMapping> = z.object({
  delimiter: z.enum(CSV_DELIMITERS),
  hasHeader: z.boolean(),
  dateColumn: column,
  dateFormat: z.enum(CSV_DATE_FORMATS),
  labelColumn: column,
  amount: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("single"), column }),
    z.object({
      kind: z.literal("split"),
      debitColumn: column,
      creditColumn: column,
    }),
  ]),
});

export interface CeilingExcess {
  label: string;
  date: string;
  /** Minor units above the ceiling once the row is counted. */
  excess: number;
}

/** A row of a file; with its details, the type and category the user chose. */
export type ImportRow = ImportedRow & { details?: RowDetails };

/** What stops a file: it is recorded whole or not at all. `index` is the position in the rows. */
export type ImportIssue =
  | SavingsPlanIssue
  /** The details contradict the amount, or a savings row names no savings account. */
  | { kind: "rowProblem"; index: number; problem: DetailsProblem }
  /** The ledger refuses the row. */
  | { kind: "rowInvalid"; index: number; ref: MessageRef }
  /** The entry chosen for replacement is not one the row can replace (any more), or is chosen twice. */
  | { kind: "replacementRefused"; index: number }
  /** The account to open with the file has a movement by now, or is archived. */
  | { kind: "openingRefused" }
  /** The transaction chosen as the other side is not one the row can be linked to (any more). */
  | { kind: "transferLinkRefused"; index: number };

export class ImportBlockedError extends Error {
  constructor(readonly issues: readonly ImportIssue[]) {
    super(`The import is blocked by ${issues.length} issue(s)`);
    this.name = "ImportBlockedError";
  }
}

export interface ImportPreview {
  newCount: number;
  duplicateCount: number;
  ceilingWarnings: CeilingExcess[];
  accountArchived: boolean;
  /** The savings rows that are new, planned along the overflow chain. */
  transfers: SavingsTransfer[];
  /** Linked pairs of transactions the import records. */
  transferCount: number;
  /** Rows recorded as the other side of a movement another account already holds. */
  linkedCount: number;
  issues: ImportIssue[];
}

/** The review chose to replace an entry marked as paid (or as transferred) by the row at `index`. */
export interface EntryReplacement {
  index: number;
  entryId: number;
}

export interface ImportRequest {
  accountId: number;
  rows: readonly ImportRow[];
  /** The savings account of the savings rows that name none. */
  savingsAccountId?: number;
  /** Checked again against the ledger: a choice that no longer holds blocks the file. */
  replacements?: readonly EntryReplacement[];
  /** Checked again too: the rows recorded as one transfer with a movement of another account. */
  transferLinks?: readonly TransferLink[];
}

export interface CommitImportRequest extends ImportRequest {
  format: ImportFormat;
  fileName: string;
  /** The mapping used, for a CSV file: offered again at the next import. */
  mapping: CsvMapping | null;
  /** SHA-256 of the account number written in the file, which this import ties to the account. */
  accountFingerprint?: string | null;
  now: Date;
  /** YYYY-MM-DD in the owner's time zone: it decides which occurrences are overdue when matching. */
  today: string;
}

export interface ImportResult extends ImportPreview {
  /** Null when every row was already there: no batch is recorded for nothing. */
  batchId: number | null;
  /** Transactions linked to the planned occurrence they settle. */
  matchedCount: number;
  /** Groups of ambiguous matches left to the owner, nothing is linked for them. */
  proposedCount: number;
  /** Entries marked as paid that a row of the file replaced. */
  replacedCount: number;
}

interface ImportKeys {
  fingerprint: string;
  contentKey: string;
}

interface FreshRow extends ImportKeys {
  /** Position in the rows of the request. */
  index: number;
  input: ValidTransactionInput;
}

/** A savings row becomes pairs of legs; the keys sit on a leg of the first pair, on the account of the file. */
interface FreshTransfer {
  /** The savings row of the file the pair comes from. */
  index: number;
  legs: [TransferLeg, TransferLeg];
  keys: ImportKeys | null;
  keyedLeg: 0 | 1;
}

/** The leg of the file, whose other side the ledger already holds. */
interface LinkedRow extends ImportKeys {
  leg: TransferLeg;
  counterpartId: number;
}

/** A payment is replaced by the bank row of its fingerprint, a transfer by the legs of its savings row. */
type CheckedReplacement =
  | { kind: "payment"; fingerprint: string; entryId: number }
  | { kind: "transfer"; index: number; entryId: number };

interface ImportPlan {
  preview: ImportPreview;
  /** The rows to record, validated once, with their fingerprint. */
  fresh: FreshRow[];
  pairs: FreshTransfer[];
  linked: LinkedRow[];
  /** The replacements checked, each with its row: a savings row replaces a planned transfer. */
  replacements: CheckedReplacement[];
}

function findKnownKeys(
  db: AppDatabase,
  accountId: number,
  rows: readonly FingerprintedRow[],
): KnownKeys {
  const keys = [...new Set(rows.flatMap((row) => [row.fingerprint, row.contentKey]))];
  const known: KnownKeys = { fingerprints: new Set(), contentKeys: new Set() };
  for (let start = 0; start < keys.length; start += KEY_CHUNK_SIZE) {
    const chunk = keys.slice(start, start + KEY_CHUNK_SIZE);
    const found = db
      .select({
        fingerprint: transactions.importFingerprint,
        contentKey: transactions.importContentKey,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, accountId),
          or(
            inArray(transactions.importFingerprint, chunk),
            inArray(transactions.importContentKey, chunk),
          ),
        ),
      )
      .all();
    for (const { fingerprint, contentKey } of found) {
      if (fingerprint !== null) known.fingerprints.add(fingerprint);
      if (contentKey !== null) known.contentKeys.add(contentKey);
    }
  }
  return known;
}

function toTransactionInput(
  accountId: number,
  row: ImportedRow,
  categoryId: number | null,
  kind: "expense" | "income",
  details?: RowDetails,
): ValidTransactionInput {
  return validateTransactionInput({
    accountId,
    date: row.date,
    amount: row.amount,
    kind,
    label: row.label,
    categoryId,
    description: details?.description,
    paymentMode: details?.paymentMode,
  });
}

/** What a row of the file does to the balance of the account that receives it. */
type BalanceFlow = Pick<ValidTransactionInput, "date" | "amount" | "label"> & {
  kind: ValidTransactionInput["kind"] | "transfer";
};

// An imported movement already happened: it is never refused, only reported.
function findCeilingExcesses(
  flows: readonly BalanceFlow[],
  balance: number,
  ceiling: number | null,
): CeilingExcess[] {
  if (ceiling === null) return [];
  const warnings: CeilingExcess[] = [];
  let running = balance;
  const byDate = [...flows].sort((a, b) => compareDates(a.date, b.date));
  for (const flow of byDate) {
    const warning = ceilingWarningFor(flow, { balance: running, ceiling });
    if (warning !== null) {
      warnings.push({
        label: flow.label,
        date: flow.date,
        excess: warning.excess,
      });
    }
    running += flow.amount;
  }
  return warnings;
}

interface FlaggedRow {
  row: FingerprintedRow;
  isDuplicate: boolean;
}

function fingerprintWithDuplicateFlags(db: AppDatabase, request: ImportRequest): FlaggedRow[] {
  // The fingerprints are computed on the amount as it is recorded (an explicit
  // type decides the sign), so that the review, which shows that amount, and the
  // file read again give the same movement the same fingerprint.
  const fingerprinted = fingerprintRows(
    request.rows.map((row) =>
      row.details === undefined
        ? row
        : { ...row, amount: signedAmountForType(row.details.type, row.amount) },
    ),
  );
  const known = findKnownKeys(db, request.accountId, fingerprinted);
  const flagged = fingerprinted.map((row) => ({ row, isDuplicate: isKnownMovement(row, known) }));
  const earlier = findUnderEarlierLabel(
    db,
    request.accountId,
    new Set(fingerprinted.map(({ contentKey }) => contentKey)),
    flagged.flatMap(({ row, isDuplicate }, index) =>
      isDuplicate || row.externalId !== null
        ? []
        : [{ index, row, texts: [row.label, request.rows[index]?.details?.description ?? ""] }],
    ),
  );
  const recorded = findRecordedByAnotherAccount(
    db,
    request.accountId,
    flagged.flatMap(({ row, isDuplicate }, index) =>
      isDuplicate || earlier.has(index)
        ? []
        : [{ index, row, details: request.rows[index]?.details }],
    ),
  );
  return flagged.map(({ row, isDuplicate }, index) => ({
    row,
    isDuplicate: isDuplicate || earlier.has(index) || recorded.has(index),
  }));
}

/**
 * The rows the account already holds under the label an earlier version gave them: the start of the
 * operation text, before it was shortened to the merchant. A stored movement answers for one row
 * only, and never when its own key is in the file: it is then the twin of another row.
 */
function findUnderEarlierLabel(
  db: AppDatabase,
  accountId: number,
  keysOfFile: ReadonlySet<string>,
  rows: readonly { index: number; row: FingerprintedRow; texts: string[] }[],
): Set<number> {
  const found = new Set<number>();
  if (rows.length === 0) return found;
  const { from, to } = dateRangeOf(rows.map(({ row }) => row));
  const stored = db
    .select({
      date: transactions.date,
      amount: transactions.amount,
      label: transactions.label,
      contentKey: transactions.importContentKey,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.accountId, accountId),
        isNotNull(transactions.importContentKey),
        between(transactions.date, from, to),
      ),
    )
    .orderBy(asc(transactions.id))
    .all()
    .filter(({ contentKey }) => contentKey !== null && !keysOfFile.has(contentKey));
  const byMovement = Map.groupBy(stored, ({ date, amount }) => `${date}|${amount}`);
  for (const { index, row, texts } of rows) {
    const candidates = byMovement.get(`${row.date}|${row.amount}`) ?? [];
    const operations = texts.map(normalizeLabel);
    const match = candidates.findIndex(({ label }) =>
      operations.some((operation) => operation.startsWith(normalizeLabel(label))),
    );
    if (match === -1) continue;
    candidates.splice(match, 1);
    found.add(index);
  }
  return found;
}

/** A row of the file as one side of a transfer, under its position in the rows. */
function transferSideOf(
  account: Pick<Account, "id" | "currency">,
  index: number,
  row: ImportedRow,
  details: RowDetails | undefined,
): TransferSide {
  return {
    id: index,
    accountId: account.id,
    currency: account.currency,
    date: row.date,
    amount: row.amount,
    reference: transferReferenceOf({ label: row.label, description: details?.description }),
    paymentMode: details?.paymentMode ?? null,
  };
}

/**
 * The rows whose movement the import of another account already recorded, as the other side of a
 * savings transfer. Only the batches of other accounts count: a savings row of this account split
 * along the overflow chain leaves legs without a fingerprint too, which would hide a real movement.
 */
function findRecordedByAnotherAccount(
  db: AppDatabase,
  accountId: number,
  rows: readonly { index: number; row: FingerprintedRow; details: RowDetails | undefined }[],
): Set<number> {
  if (rows.length === 0) return new Set();
  const { from, to } = dateRangeOf(rows.map(({ row }) => row));
  const legs = db
    .select({
      id: transactions.id,
      date: transactions.date,
      amount: transactions.amount,
      label: transactions.label,
      description: transactions.description,
      paymentMode: transactions.paymentMode,
    })
    .from(transactions)
    .innerJoin(importBatches, eq(transactions.importBatchId, importBatches.id))
    .where(
      and(
        eq(transactions.accountId, accountId),
        eq(transactions.kind, "transfer"),
        isNull(transactions.importFingerprint),
        ne(importBatches.accountId, accountId),
        between(
          transactions.date,
          addDays(from, -MAX_TRANSFER_DELAY_DAYS),
          addDays(to, MAX_TRANSFER_DELAY_DAYS),
        ),
      ),
    )
    .orderBy(asc(transactions.id))
    .all();
  if (legs.length === 0) return new Set();
  const account = getAccount(db, accountId);
  const { currency } = account;
  return findRecordedSides(
    rows.map(({ index, row, details }) => transferSideOf(account, index, row, details)),
    legs.map(({ label, description, ...leg }): TransferSide => ({
      ...leg,
      accountId,
      currency,
      reference: transferReferenceOf({ label, description }),
    })),
  );
}

/** For each row, in order, whether the account already holds that movement. Writes nothing. */
export function findDuplicateRows(db: AppDatabase, request: ImportRequest): boolean[] {
  return fingerprintWithDuplicateFlags(db, request).map(({ isDuplicate }) => isDuplicate);
}

// A reviewed row has the category the review showed, or none: the rules were applied when the file
// was read. A row that no one reviewed takes that of the first rule that matches.
function categoryOf(
  db: AppDatabase,
  accountId: number,
  row: ImportedRow,
  kind: "expense" | "income",
  details: RowDetails | undefined,
  rules: readonly CategorizationRule[],
): number | null {
  if (details !== undefined) {
    if (details.categoryId !== null) {
      assertCategoryAssignable(kind, getCategory(db, details.categoryId));
    }
    return details.categoryId;
  }
  return findMatchingRule(rules, { label: row.label, accountId })?.categoryId ?? null;
}

interface RowOutcome {
  fresh: FreshRow[];
  /** Every row that moves the balance, in the order of the file. */
  flows: BalanceFlow[];
  movements: SavingsMovement[];
  savingsRows: Map<number, FingerprintedRow>;
  issues: ImportIssue[];
}

function planRow(
  db: AppDatabase,
  request: ImportRequest,
  index: number,
  fileRow: FingerprintedRow,
  rules: readonly CategorizationRule[],
  accountsById: ReadonlyMap<number, Account>,
  outcome: RowOutcome,
): void {
  const given = request.rows[index]?.details;
  const details: RowDetails | undefined =
    given === undefined ? undefined : withDefaultSavingsAccount(given, request.savingsAccountId);
  const problem = details === undefined ? null : checkRowDetails(details);
  if (problem !== null) {
    outcome.issues.push({ kind: "rowProblem", index, problem });
    return;
  }

  // The amount already follows the explicit type, see fingerprintWithDuplicateFlags.
  const row = fileRow;
  const kind = details?.type ?? (row.amount > 0 ? "income" : "expense");
  if (kind === "savings") {
    const savingsAccountId = details?.savingsAccountId ?? null;
    if (savingsAccountId === null) {
      throw new Error("A savings row without a savings account passed the check");
    }
    const refusal = checkSavingsAccount(request.accountId, accountsById.get(savingsAccountId));
    if (refusal !== null) {
      outcome.issues.push({ kind: "rowInvalid", index, ref: refusal });
      return;
    }
    outcome.movements.push({
      index,
      date: row.date,
      amount: row.amount,
      savingsAccountId,
      receivingAccountId: request.accountId,
    });
    outcome.flows.push({
      date: row.date,
      amount: row.amount,
      label: row.label,
      kind: "transfer",
    });
    outcome.savingsRows.set(index, row);
    return;
  }
  try {
    const categoryId = categoryOf(db, request.accountId, row, kind, details, rules);
    const input = toTransactionInput(request.accountId, row, categoryId, kind, details);
    outcome.fresh.push({
      index,
      input,
      fingerprint: row.fingerprint,
      contentKey: row.contentKey,
    });
    outcome.flows.push(input);
  } catch (error) {
    // Rows without details keep failing loudly: only the review gives a row to fix.
    if (details === undefined) throw error;
    if (error instanceof CategoryNotFoundError) {
      outcome.issues.push({
        kind: "rowInvalid",
        index,
        ref: messageRef("importCategoryUnknown"),
      });
      return;
    }
    if (!(error instanceof TransactionValidationError)) throw error;
    outcome.issues.push({ kind: "rowInvalid", index, ref: error.ref });
  }
}

// One row can split into several pairs that fail alike: it is reported once.
function buildSavingsPairs(
  request: ImportRequest,
  transfers: readonly SavingsTransfer[],
  accounts: readonly OverflowAccount[],
  savingsRows: ReadonlyMap<number, FingerprintedRow>,
): { pairs: FreshTransfer[]; issues: ImportIssue[] } {
  const { accountId } = request;
  const endpointOf = (id: number) => {
    const found = accounts.find((account) => account.id === id);
    if (found === undefined) throw new Error(`Unknown account ${id}`);
    return found;
  };
  const pairs: FreshTransfer[] = [];
  const issues: ImportIssue[] = [];

  for (const transfer of transfers) {
    const row = savingsRows.get(transfer.index);
    if (row === undefined) throw new Error(`Unknown savings row ${transfer.index}`);
    const parts = transfer.placements.map((placement) =>
      transfer.kind === "deposit"
        ? { source: accountId, destination: placement.accountId, amount: placement.amount }
        : { source: placement.accountId, destination: accountId, amount: placement.amount },
    );
    try {
      const rowPairs = parts.map((part): FreshTransfer => ({
        index: transfer.index,
        legs: buildTransferLegs({
          source: endpointOf(part.source),
          destination: endpointOf(part.destination),
          amount: part.amount,
          date: row.date,
          label: row.label,
          description: request.rows[transfer.index]?.details?.description,
        }),
        keys: null,
        keyedLeg: transfer.kind === "deposit" ? 0 : 1,
      }));
      const [first] = rowPairs;
      if (first !== undefined) {
        first.keys = { fingerprint: row.fingerprint, contentKey: row.contentKey };
      }
      pairs.push(...rowPairs);
    } catch (error) {
      if (!(error instanceof TransactionValidationError)) throw error;
      issues.push({ kind: "rowInvalid", index: transfer.index, ref: error.ref });
    }
  }
  return { pairs, issues };
}

/**
 * The replacements that hold: the row is new, and the entry is still one it can replace
 * (`findEnteredPayments`), a savings row as a whole against a planned transfer; an entry or a row
 * chosen twice is refused at its second use. `removed` is what the replaced entries take out of
 * the balances, every leg of a transfer included.
 */
function checkReplacements(
  db: AppDatabase,
  outcome: Pick<RowOutcome, "fresh" | "movements">,
  replacements: readonly EntryReplacement[],
): { checked: CheckedReplacement[]; issues: ImportIssue[]; removed: AssertionMovement[] } {
  if (replacements.length === 0) return { checked: [], issues: [], removed: [] };
  const fingerprintOf = new Map(
    outcome.fresh.map(({ index, fingerprint }) => [index, fingerprint]),
  );
  const rows: MatchTransaction[] = [
    ...outcome.fresh.map(({ index, input }) => ({ ...input, id: index })),
    ...outcome.movements.map(savingsRowTransaction),
  ];
  const entered = listEnteredPayments(db, [...new Set(rows.map((row) => row.accountId))]);
  const enteredById = new Map(entered.map((entry) => [entry.id, entry]));
  const candidates = new Map(
    findEnteredPayments(rows, entered).map(({ rowId, candidates }) => [
      rowId,
      new Set(candidates.map((entry) => entry.id)),
    ]),
  );
  const usedRows = new Set<number>();
  const usedEntries = new Set<number>();
  const checked: CheckedReplacement[] = [];
  const issues: ImportIssue[] = [];
  const removed: AssertionMovement[] = [];
  for (const { index, entryId } of replacements) {
    const entry = enteredById.get(entryId);
    // A candidate of a row is a listed entry, and the row is new: its fingerprint is known.
    const holds =
      entry !== undefined &&
      candidates.get(index)?.has(entryId) === true &&
      !usedRows.has(index) &&
      !usedEntries.has(entryId);
    if (!holds) {
      issues.push({ kind: "replacementRefused", index });
      continue;
    }
    usedRows.add(index);
    usedEntries.add(entryId);
    checked.push(
      entry.kind === "transfer"
        ? { kind: "transfer", index, entryId }
        : { kind: "payment", fingerprint: fingerprintOf.get(index)!, entryId },
    );
    removed.push(...entry.movements);
  }
  return { checked, issues, removed };
}

/**
 * The links that hold, by row: the row is new and replaces no entry, and the counterpart is one of
 * its matches (`findTransferMatches`); a row or a counterpart used twice is refused at its second use.
 */
function checkTransferLinks(
  db: AppDatabase,
  request: ImportRequest,
  flagged: readonly FlaggedRow[],
): { counterpartOf: Map<number, number>; issues: ImportIssue[] } {
  const counterpartOf = new Map<number, number>();
  const issues: ImportIssue[] = [];
  const links = request.transferLinks ?? [];
  if (links.length === 0) return { counterpartOf, issues };

  const account = getAccount(db, request.accountId);
  const sides = flagged.flatMap(({ row, isDuplicate }, index) =>
    isDuplicate ? [] : [transferSideOf(account, index, row, request.rows[index]?.details)],
  );
  const candidates = new Map(
    findTransferMatches(sides, listTransferCandidates(db)).map(({ rowId, candidates }) => [
      rowId,
      new Set(candidates.map(({ id }) => id)),
    ]),
  );
  const replacingRows = new Set(request.replacements?.map(({ index }) => index));
  const usedCounterparts = new Set<number>();
  for (const { index, counterpartId } of links) {
    const holds =
      candidates.get(index)?.has(counterpartId) === true &&
      !replacingRows.has(index) &&
      !counterpartOf.has(index) &&
      !usedCounterparts.has(counterpartId);
    if (!holds) {
      issues.push({ kind: "transferLinkRefused", index });
      continue;
    }
    counterpartOf.set(index, counterpartId);
    usedCounterparts.add(counterpartId);
  }
  return { counterpartOf, issues };
}

/** The leg of a linked row: the bank says which account the money went to, so nothing is split. */
function linkedRowOf(
  request: ImportRequest,
  index: number,
  row: FingerprintedRow,
  counterpartId: number,
): LinkedRow {
  const { accountId, date, amount, label, description } = toTransactionInput(
    request.accountId,
    row,
    null,
    row.amount > 0 ? "income" : "expense",
    request.rows[index]?.details,
  );
  return {
    leg: {
      accountId,
      date,
      amount,
      kind: "transfer",
      label,
      description: description ?? null,
      paymentMode: "transfer",
    },
    counterpartId,
    fingerprint: row.fingerprint,
    contentKey: row.contentKey,
  };
}

function sumOn(movements: readonly AssertionMovement[], accountId: number): number {
  return movements.reduce(
    (sum, movement) => (movement.accountId === accountId ? sum + movement.amount : sum),
    0,
  );
}

function planImport(db: AppDatabase, request: ImportRequest): ImportPlan {
  const account = getAccount(db, request.accountId);
  const flagged = fingerprintWithDuplicateFlags(db, request);
  const rules = listApplicableRules(db);
  const accountsById = new Map(
    listAccounts(db, { includeArchived: true }).map((stored) => [stored.id, stored]),
  );
  const outcome: RowOutcome = {
    fresh: [],
    flows: [],
    movements: [],
    savingsRows: new Map(),
    issues: [],
  };
  const links = checkTransferLinks(db, request, flagged);
  const linked: LinkedRow[] = [];
  let newCount = 0;
  flagged.forEach(({ row, isDuplicate }, index) => {
    if (isDuplicate) return;
    newCount += 1;
    const counterpartId = links.counterpartOf.get(index);
    if (counterpartId !== undefined) {
      const linkedRow = linkedRowOf(request, index, row, counterpartId);
      linked.push(linkedRow);
      outcome.flows.push(linkedRow.leg);
      return;
    }
    planRow(db, request, index, row, rules, accountsById, outcome);
  });

  let transfers: SavingsTransfer[] = [];
  let pairs: FreshTransfer[] = [];
  const replacements = checkReplacements(db, outcome, request.replacements ?? []);
  const issues = [...links.issues, ...outcome.issues, ...replacements.issues];
  if (outcome.movements.length > 0) {
    const accounts = withoutMovements(listOverflowAccounts(db), replacements.removed);
    const plan = planSavingsTransfers(outcome.movements, accounts);
    const built = buildSavingsPairs(request, plan.transfers, accounts, outcome.savingsRows);
    transfers = plan.transfers;
    pairs = built.pairs;
    issues.push(...plan.issues, ...built.issues);
  }

  return {
    fresh: outcome.fresh,
    pairs,
    linked,
    replacements: replacements.checked,
    preview: {
      newCount,
      duplicateCount: flagged.length - newCount,
      ceilingWarnings: findCeilingExcesses(
        outcome.flows,
        getAccountBalance(db, account.id) - sumOn(replacements.removed, account.id),
        account.depositCeiling,
      ),
      accountArchived: account.archived,
      transfers,
      transferCount: pairs.length + linked.length,
      linkedCount: linked.length,
      issues,
    },
  };
}

/** What an import would do, without writing anything. */
export function previewImport(db: AppDatabase, request: ImportRequest): ImportPreview {
  return planImport(db, request).preview;
}

function legColumns(pair: FreshTransfer, batchId: number): [LegImportColumns, LegImportColumns] {
  const columns: [LegImportColumns, LegImportColumns] = [
    { importBatchId: batchId },
    { importBatchId: batchId },
  ];
  if (pair.keys !== null) {
    columns[pair.keyedLeg] = {
      importBatchId: batchId,
      importFingerprint: pair.keys.fingerprint,
      importContentKey: pair.keys.contentKey,
    };
  }
  return columns;
}

/**
 * Records each linked row as a leg, and makes the movement of the other account its other leg. No
 * amount and no date changes, so no balance does, and an archived account may hold that movement.
 */
function writeLinkedRows(
  db: Pick<AppDatabase, "select" | "insert" | "update">,
  linked: readonly LinkedRow[],
  batchId: number,
): void {
  const counterpartBatchIds = linked.flatMap(
    ({ counterpartId }) =>
      db
        .select({ batchId: transactions.importBatchId })
        .from(transactions)
        .where(eq(transactions.id, counterpartId))
        .get()?.batchId ?? [],
  );
  keepBatchDigests(db, counterpartBatchIds, () => {
    for (const { leg, counterpartId, fingerprint, contentKey } of linked) {
      const { id } = db
        .insert(transactions)
        .values({
          ...leg,
          transferCounterpartId: counterpartId,
          importBatchId: batchId,
          importFingerprint: fingerprint,
          importContentKey: contentKey,
        })
        .returning({ id: transactions.id })
        .get();
      db.update(transactions)
        .set({
          kind: "transfer",
          categoryId: null,
          categoryFromPlannedItem: false,
          paymentMode: "transfer",
          transferCounterpartId: id,
        })
        .where(eq(transactions.id, counterpartId))
        .run();
    }
  });
}

/**
 * Records the rows that are not already known as transactions, under one
 * batch, all or nothing: a savings row is recorded as linked pairs of
 * transfers, and any issue (a part that fits nowhere, a loop in the chain, a
 * row the ledger refuses) blocks the whole file. A row matching a
 * categorization rule is categorized, the others wait in the to-categorize
 * queue. An archived account and a ceiling exceeded do not refuse the import
 * (DOMAIN, imports are the exception).
 */
export function commitImport(db: AppDatabase, request: CommitImportRequest): ImportResult {
  const { fresh, pairs, linked, replacements, preview } = planImport(db, request);
  if (preview.issues.length > 0) throw new ImportBlockedError(preview.issues);
  if (preview.newCount === 0) return { ...preview, batchId: null, ...NO_MATCHES, replacedCount: 0 };

  // The unique fingerprint index backs the plan: an identical import running
  // at the same time fails here and rolls back instead of duplicating.
  return db.transaction((tx) => {
    const batch = tx
      .insert(importBatches)
      .values({
        accountId: request.accountId,
        format: request.format,
        importedAt: request.now.toISOString(),
        fileName: request.fileName,
        mapping: request.mapping === null ? null : JSON.stringify(request.mapping),
        accountFingerprint: request.accountFingerprint,
      })
      .returning()
      .get();

    for (let start = 0; start < fresh.length; start += INSERT_CHUNK_SIZE) {
      tx.insert(transactions)
        .values(
          fresh
            .slice(start, start + INSERT_CHUNK_SIZE)
            .map(({ input, fingerprint, contentKey }) => ({
              ...input,
              importBatchId: batch.id,
              importFingerprint: fingerprint,
              importContentKey: contentKey,
            })),
        )
        .run();
    }
    // The outgoing legs of each savings row, which settle a planned transfer together.
    const outgoingOf = new Map<number, number[]>();
    for (const pair of pairs) {
      const [outgoing] = insertTransferLegs(tx, pair.legs, legColumns(pair, batch.id));
      outgoingOf.set(pair.index, [...(outgoingOf.get(pair.index) ?? []), outgoing.id]);
    }

    writeLinkedRows(tx, linked, batch.id);

    // Before the matching, which leaves the linked rows alone, and before the digest, which must
    // hash what the bank rows took from the entries they replace.
    for (const replacement of replacements) {
      const { entryId } = replacement;
      if (replacement.kind === "transfer") {
        replaceEnteredTransfer(tx, {
          outgoingLegIds: outgoingOf.get(replacement.index) ?? [],
          entryId,
        });
        continue;
      }
      const { fingerprint } = replacement;
      const bankRow = tx
        .select({ id: transactions.id })
        .from(transactions)
        .where(
          and(
            eq(transactions.importBatchId, batch.id),
            eq(transactions.importFingerprint, fingerprint),
          ),
        )
        .get();
      if (bankRow === undefined)
        throw new Error(`No row of batch ${batch.id} has fingerprint ${fingerprint}`);
      replaceEnteredPayment(tx, { bankRowId: bankRow.id, entryId });
    }

    // Before the digest: a category inherited from a planned item is part of what the undo checks.
    const matches = applyImportMatches(tx, { batchId: batch.id, today: request.today });

    // Read back, not computed from the plan: the undo hashes what the rows hold.
    recordBatchDigest(tx, batch.id);
    // A replaced entry leaves its occurrence settled by the bank row: it counts as matched.
    return {
      ...preview,
      batchId: batch.id,
      ...matches,
      matchedCount: matches.matchedCount + replacements.length,
      replacedCount: replacements.length,
    };
  });
}

export function listImportBatches(db: AppDatabase, accountId: number): ImportBatch[] {
  return db
    .select()
    .from(importBatches)
    .where(eq(importBatches.accountId, accountId))
    .orderBy(desc(importBatches.id))
    .all();
}

/**
 * The mapping of the latest import on the account that had one. Stored data is
 * validated on load: a mapping that no longer fits is dropped, not trusted.
 */
export function getLastCsvMapping(db: AppDatabase, accountId: number): CsvMapping | null {
  const latest = db
    .select({ mapping: importBatches.mapping })
    .from(importBatches)
    .where(and(eq(importBatches.accountId, accountId), isNotNull(importBatches.mapping)))
    .orderBy(desc(importBatches.id))
    .limit(1)
    .get();
  if (latest?.mapping == null) return null;

  try {
    const parsed = csvMappingSchema.safeParse(JSON.parse(latest.mapping));
    return parsed.success ? parsed.data : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}
