import {
  amountTextForType,
  readImportDraft,
  type ImportDraft,
  type RowDetails,
  type RowProblem,
} from "../../domain/import-draft";
import {
  findAccountMismatches,
  type AccountMismatch,
  type ActiveAccount,
  type KnownStatementAccount,
} from "../../domain/account-match";
import { daysBetween } from "../../domain/calendar-date";
import {
  confirmReasons,
  isFileRecorded,
  isFileToImport,
  reviewRowProblem,
  rowConfirmReasons,
  typeAgainstSignReason,
  type ConfirmReason,
  type FilePhase,
} from "../../domain/import-review";
import {
  fingerprintRows,
  isKnownMovement,
  type ImportedRow,
  type KnownKeys,
} from "../../domain/import-row";
import {
  compareDates,
  firstMovementDate,
  lastMovementDate,
  orderFilesByDate,
} from "../../domain/import-savings";
import type { ReportedImportIssue } from "./describe-issues";
import type { SettledEnteredChoices } from "./entered-payments";
import type { StagedFile, StagedRowView } from "./import-form-data";
import type { ReviewTransfer } from "./transfer-links";

/** The id a select holds; the empty option means no choice. */
export function parseOptionalId(value: string): number | null {
  return value === "" ? null : Number(value);
}

export type EditableField = "date" | "label" | "amount";

/** What the user changed on a row, kept to be applied again when the file is read again. */
export interface RowCorrection {
  draft: Partial<Pick<ImportDraft, EditableField>>;
  details: Partial<RowDetails>;
}

/** A row with what is wrong with it, kept up to date as it is edited: the others are not read again. */
export interface ReviewRow extends StagedRowView {
  /**
   * The amount as the file or the user gave it. The cell shows `draft.amount`,
   * which follows the type; this one decides whether the type goes against the sign.
   */
  sourceAmount: string;
  problem: RowProblem | null;
  /** The account held the movement when the file was read; `isDuplicate` also counts the other files. */
  isInAccount: boolean;
  /** Why the guessed type is doubtful; emptied once the user chooses a type. */
  guessReasons: ConfirmReason[];
  /** Everything the user is asked to confirm, in text: the guess and a sign taken from the type. */
  confirmReasons: ConfirmReason[];
  needsConfirmation: boolean;
  /** Null until the user changes the row. */
  correction: RowCorrection | null;
  /** The other account of a row linked as a transfer (`withLinkedRows`); null for any other row. */
  linkedTo: string | null;
}

/** What the last attempt to import a file said. */
export interface Outcome {
  message: string;
  warnings: string[];
  /** What blocks the file, when the ledger refused it as a whole. */
  issues: ReportedImportIssue[];
  /** The batch the file was recorded in, to check the balance at its end; null when none was recorded. */
  batchId: number | null;
  /** The date the file ends on, YYYY-MM-DD, shown before the balance is typed; null when no batch. */
  endDate: string | null;
  /** Movements recorded, without the duplicates. */
  importedCount: number;
  /** Entries marked as paid that the file replaced: the undo says it does not bring them back. */
  replacedCount: number;
  /** What the file linked: its movements are no longer free for the files after it. */
  transfers: ReviewTransfer[];
}

export const NOTHING_RECORDED: Outcome = {
  message: "",
  warnings: [],
  issues: [],
  batchId: null,
  endDate: null,
  importedCount: 0,
  replacedCount: 0,
  transfers: [],
};

export interface ReviewFile extends Omit<StagedFile, "rows"> {
  /** Position of the file among those the user chose, which the review reorders by date. */
  sourceIndex: number;
  rows: ReviewRow[];
  phase: FilePhase;
  outcome: Outcome | null;
  /**
   * Why the last attempt to read the file again with other columns failed. The
   * rows are still those of the earlier reading, so the file is not imported
   * until a reading succeeds.
   */
  rereadError: string | null;
  /** What the last successful reading did with the user's corrections; null before any. */
  lastReread: RereadSummary | null;
}

/** Corrections carried over to the new rows, and those whose line the new reading no longer has. */
export interface RereadSummary {
  kept: number;
  dropped: number;
}

export interface ReviewState {
  /** In the order the files are imported. */
  files: ReviewFile[];
  /** The savings account of the savings rows that name none. */
  defaultSavingsAccountId: number | null;
}

/** Where a row is: its file, then its place in it. */
export interface RowPlace {
  file: number;
  row: number;
}

export type ReviewAction =
  | { type: "edit"; file: number; row: number; field: EditableField; value: string }
  | { type: "settleAmount"; file: number; row: number }
  | { type: "setDetails"; file: number; row: number; details: Partial<RowDetails> }
  | { type: "setDetailsMany"; rows: readonly RowPlace[]; details: Partial<RowDetails> }
  /** The file was read again, with other columns: the corrections follow their line. */
  | { type: "replaceFile"; file: number; staged: StagedFile }
  /** Every file was read again, for another account: the corrections follow their line too. */
  | {
      type: "replaceAll";
      /** In the order the files were chosen. */
      staged: readonly StagedFile[];
      defaultSavingsAccountId: number | null;
    }
  /** Reading the file again failed: it keeps its rows and says why. */
  | { type: "rereadFailed"; file: number; message: string }
  | { type: "setDefaultSavings"; savingsAccountId: number | null }
  | { type: "setPhase"; file: number; phase: FilePhase; outcome?: Outcome };

function withConfirmation(
  row: Omit<ReviewRow, "confirmReasons" | "needsConfirmation">,
  currency: string,
): ReviewRow {
  const source = { ...row.draft, amount: row.sourceAmount };
  const reasons = rowConfirmReasons(
    row.guessReasons,
    typeAgainstSignReason(source, row.details, currency),
  );
  return { ...row, confirmReasons: reasons, needsConfirmation: reasons.length > 0 };
}

// The cell shows the amount that will be recorded: the sign follows the type.
function withShownAmount(
  row: Omit<ReviewRow, "confirmReasons" | "needsConfirmation">,
  currency: string,
): Omit<ReviewRow, "confirmReasons" | "needsConfirmation"> {
  const amount = amountTextForType(row.sourceAmount, row.details.type, currency);
  return { ...row, draft: { ...row.draft, amount } };
}

function reviewRow(
  row: StagedRowView,
  currency: string,
  defaultSavingsAccountId: number | null,
): ReviewRow {
  return withConfirmation(
    withShownAmount(
      {
        ...row,
        isInAccount: row.isDuplicate,
        sourceAmount: row.draft.amount,
        problem: reviewRowProblem(row.draft, row.details, currency, defaultSavingsAccountId),
        guessReasons: confirmReasons(row.guess),
        correction: null,
        linkedTo: null,
      },
      currency,
    ),
    currency,
  );
}

function reviewFile(
  { rows, ...file }: StagedFile,
  sourceIndex: number,
  defaultSavingsAccountId: number | null,
): ReviewFile {
  return {
    ...file,
    sourceIndex,
    rows: rows.map((row) => reviewRow(row, file.currency, defaultSavingsAccountId)),
    phase: file.status === "failed" ? "failed" : "reviewing",
    outcome: null,
    rereadError: null,
    lastReread: null,
  };
}

// The new reading is corrected again with what the user changed on each line
// the file still has; the corrections of the other lines are counted and dropped.
function readAgain(
  staged: StagedFile,
  previous: ReviewFile,
  defaultSavingsAccountId: number | null,
): ReviewFile {
  const corrections = new Map(
    previous.rows.flatMap((row) => (row.correction === null ? [] : [[row.line, row.correction]])),
  );
  let kept = 0;
  const base = reviewFile(staged, previous.sourceIndex, defaultSavingsAccountId);
  const rows = base.rows.map((row) => {
    const correction = corrections.get(row.line);
    if (correction === undefined) return row;
    kept += 1;
    return applyCorrection(row, correction, base.currency, defaultSavingsAccountId);
  });
  return { ...base, rows, lastReread: { kept, dropped: corrections.size - kept } };
}

// Two exports of the same period hold the same movements: the import keeps the first one, so the
// others are duplicates from the start, as long as the first file is imported. The occurrence
// number of the fingerprint keeps two real twins of one file apart.
function withRepeatsFlagged(files: readonly ReviewFile[]): ReviewFile[] {
  const seen: KnownKeys = { fingerprints: new Set(), contentKeys: new Set() };
  return files.map((file) => {
    if (!isFileRecorded(file)) return file;
    const read = file.rows.flatMap((row, index) => {
      const reading = readImportDraft(row.draft, file.currency);
      return reading.ok ? [{ index, row: reading.row }] : [];
    });
    const prints = fingerprintRows(read.map(({ row }) => row));
    const repeated = new Set(
      prints.flatMap((print, position) =>
        isKnownMovement(print, seen) ? [read[position]?.index] : [],
      ),
    );
    for (const { fingerprint, contentKey } of prints) {
      seen.fingerprints.add(fingerprint);
      seen.contentKeys.add(contentKey);
    }
    const rows = file.rows.map((row, index) => {
      const isDuplicate = row.isInAccount || repeated.has(index);
      return isDuplicate === row.isDuplicate ? row : { ...row, isDuplicate };
    });
    return rows.some((row, index) => row !== file.rows[index]) ? { ...file, rows } : file;
  });
}

// The files are listed by date; a file the user already corrected is read again, the others are new.
function reviewFiles(
  files: readonly StagedFile[],
  defaultSavingsAccountId: number | null,
  earlier: ReadonlyMap<number, ReviewFile>,
): ReviewState {
  const chosen = files.map((file, index) => ({ ...file, sourceIndex: index }));
  return {
    defaultSavingsAccountId,
    files: orderFilesByDate(chosen).map(({ sourceIndex, ...file }) => {
      const previous = earlier.get(sourceIndex);
      return previous === undefined
        ? reviewFile(file, sourceIndex, defaultSavingsAccountId)
        : readAgain(file, previous, defaultSavingsAccountId);
    }),
  };
}

export function initReview(
  files: readonly StagedFile[],
  defaultSavingsAccountId: number | null,
): ReviewState {
  const { files: reviewed } = reviewFiles(files, defaultSavingsAccountId, new Map());
  return { defaultSavingsAccountId, files: withRepeatsFlagged(reviewed) };
}

/** Why a file cannot be imported yet: one reason per choice it waits for. */
export type ImportBlocker = "rereadFailed" | "rowsToFix" | "enteredToChoose" | "entryChosenTwice";

/** The reasons that hold the import of a file, in the order they are told. */
export function importBlockers(
  file: ReviewFile,
  entered: Pick<SettledEnteredChoices, "unsettledCount" | "isEntryChosenTwice">,
): ImportBlocker[] {
  if (file.phase !== "reviewing") return [];
  const blockers: [ImportBlocker, boolean][] = [
    ["rereadFailed", file.rereadError !== null],
    ["rowsToFix", file.rows.some((row) => row.problem !== null)],
    ["enteredToChoose", entered.unsettledCount > 0],
    ["entryChosenTwice", entered.unsettledCount === 0 && entered.isEntryChosenTwice],
  ];
  return blockers.flatMap(([blocker, holds]) => (holds ? [blocker] : []));
}

/** The movement a row would record; null for a duplicate and for a row still to fix. */
export function rowToImport(row: ReviewRow, currency: string): ImportedRow | null {
  if (row.isDuplicate) return null;
  const reading = readImportDraft(row.draft, currency);
  return reading.ok ? reading.row : null;
}

export interface ReviewTotals {
  /** Movements to import. */
  count: number;
  incoming: number;
  /** Negative, in minor units. */
  outgoing: number;
  duplicates: number;
  /** YYYY-MM-DD; null without a movement to import. */
  firstDate: string | null;
  lastDate: string | null;
}

// Statements are monthly at most, so a longer silence between two files is a missing one.
const MISSING_STATEMENT_DAYS = 45;

/** The spans no file covers: a statement of the period was probably forgotten. */
export function uncoveredSpans(files: readonly ReviewFile[]): { after: string; before: string }[] {
  const covered = files
    .flatMap(({ rows, balances }) => {
      const dates = rows.map(({ draft }) => draft.date);
      const from = balances.opening?.date ?? firstMovementDate(dates);
      const to = balances.closing?.date ?? lastMovementDate(dates);
      return from === null || to === null ? [] : [{ from, to }];
    })
    .toSorted((a, b) => compareDates(a.from, b.from));
  let last: string | null = null;
  return covered.flatMap(({ from, to }) => {
    const span =
      last !== null && daysBetween(last, from) > MISSING_STATEMENT_DAYS
        ? [{ after: last, before: from }]
        : [];
    if (last === null || compareDates(to, last) > 0) last = to;
    return span;
  });
}

/** The files that belong to another account, once the numbers this review recorded are known too. */
export function accountMismatches(
  files: readonly ReviewFile[],
  receivingAccountId: number,
  accounts: readonly ActiveAccount[],
  known: readonly KnownStatementAccount[],
): AccountMismatch[] {
  const recorded = files.flatMap(({ account, phase, outcome }) =>
    account !== null && phase === "done" && outcome !== null && outcome.batchId !== null
      ? [{ fingerprint: account.fingerprint, accountId: receivingAccountId }]
      : [],
  );
  return findAccountMismatches(
    files.map((file) => ({ account: file.account, isToImport: isFileToImport(file) })),
    receivingAccountId,
    accounts,
    // The most recent import of a number wins.
    [...recorded, ...known],
  );
}

/** What the given files hold together, before anything is recorded. */
export function reviewTotals(files: readonly ReviewFile[]): ReviewTotals {
  const rows = files.flatMap((file) =>
    file.rows.flatMap((row) => rowToImport(row, file.currency) ?? []),
  );
  const amounts = rows.map(({ amount }) => amount);
  const dates = rows.map(({ date }) => date);
  return {
    count: rows.length,
    incoming: amounts.filter((amount) => amount > 0).reduce((sum, amount) => sum + amount, 0),
    outgoing: amounts.filter((amount) => amount < 0).reduce((sum, amount) => sum + amount, 0),
    duplicates: files.reduce(
      (sum, file) => sum + file.rows.filter(({ isDuplicate }) => isDuplicate).length,
      0,
    ),
    firstDate: firstMovementDate(dates),
    lastDate: lastMovementDate(dates),
  };
}

// A savings row has no category and a row of another type has no savings account.
function mergeDetails(current: RowDetails, patch: Partial<RowDetails>): RowDetails {
  const merged = { ...current, ...patch };
  return merged.type === "savings"
    ? { ...merged, categoryId: null }
    : { ...merged, savingsAccountId: null };
}

function updateFile(
  state: ReviewState,
  index: number,
  update: (file: ReviewFile) => ReviewFile,
): ReviewState {
  const file = state.files[index];
  if (file === undefined) return state;
  const updated = update(file);
  if (updated === file) return state;
  return { ...state, files: state.files.map((other, i) => (i === index ? updated : other)) };
}

// Edited rows are only kept while the file is being reviewed; the outcome of an
// earlier attempt describes rows that are no longer the same.
function updateRows(
  state: ReviewState,
  fileIndex: number,
  rowIndexes: readonly number[],
  update: (row: ReviewRow, file: ReviewFile) => ReviewRow,
): ReviewState {
  return updateFile(state, fileIndex, (file) => {
    const targets = new Set(rowIndexes.filter((index) => file.rows[index] !== undefined));
    if (targets.size === 0 || file.phase !== "reviewing") return file;
    const rows = file.rows.map((row, i) => (targets.has(i) ? update(row, file) : row));
    // The note on the last reading describes rows that are no longer the ones shown.
    const isChanged = rows.some((row, i) => row !== file.rows[i]);
    return {
      ...file,
      rows,
      outcome: null,
      lastReread: isChanged ? null : file.lastReread,
    };
  });
}

function updateRow(
  state: ReviewState,
  fileIndex: number,
  rowIndex: number,
  update: (row: ReviewRow, file: ReviewFile) => ReviewRow,
): ReviewState {
  return updateRows(state, fileIndex, [rowIndex], update);
}

function applyDetails(
  row: ReviewRow,
  currency: string,
  patch: Partial<RowDetails>,
  defaultSavingsAccountId: number | null,
): ReviewRow {
  const details = mergeDetails(row.details, patch);
  const shown = withShownAmount({ ...row, details }, currency);
  return withConfirmation(
    {
      ...shown,
      problem: reviewRowProblem(shown.draft, details, currency, defaultSavingsAccountId),
      guessReasons: patch.type === undefined ? row.guessReasons : [],
      correction: {
        draft: row.correction?.draft ?? {},
        details: { ...row.correction?.details, ...patch },
      },
    },
    currency,
  );
}

function applyDraftEdit(
  row: ReviewRow,
  currency: string,
  edit: Partial<Pick<ImportDraft, EditableField>>,
  defaultSavingsAccountId: number | null,
): ReviewRow {
  const draft = { ...row.draft, ...edit };
  return withConfirmation(
    {
      ...row,
      draft,
      sourceAmount: edit.amount ?? row.sourceAmount,
      problem: reviewRowProblem(draft, row.details, currency, defaultSavingsAccountId),
      correction: {
        draft: { ...row.correction?.draft, ...edit },
        details: row.correction?.details ?? {},
      },
    },
    currency,
  );
}

function applyCorrection(
  row: ReviewRow,
  correction: RowCorrection,
  currency: string,
  defaultSavingsAccountId: number | null,
): ReviewRow {
  return applyDetails(
    applyDraftEdit(row, currency, correction.draft, defaultSavingsAccountId),
    currency,
    correction.details,
    defaultSavingsAccountId,
  );
}

/** Any change to a row or a file may make or undo a repeat in the files after it. */
export function reviewReducer(state: ReviewState, action: ReviewAction): ReviewState {
  const next = applyAction(state, action);
  return next === state
    ? state
    : { ...next, files: withRepeatsFlagged(next.files).map(withFirstDate) };
}

// A corrected date can change which file comes first, and so which balance opens the account.
function withFirstDate(file: ReviewFile): ReviewFile {
  const firstDate = firstMovementDate(file.rows.map(({ draft }) => draft.date));
  return firstDate === file.firstDate ? file : { ...file, firstDate };
}

/** Positions of the files still to import, by date: the order `planReview` plans them in. */
export function importOrder(files: readonly ReviewFile[]): number[] {
  return orderFilesByDate(
    files.flatMap(({ phase, firstDate }, index) =>
      phase === "reviewing" ? [{ firstDate, index }] : [],
    ),
  ).map(({ index }) => index);
}

function applyAction(state: ReviewState, action: ReviewAction): ReviewState {
  const { defaultSavingsAccountId } = state;

  switch (action.type) {
    case "edit":
      return updateRow(state, action.file, action.row, (row, file) =>
        applyDraftEdit(
          row,
          file.currency,
          { [action.field]: action.value },
          defaultSavingsAccountId,
        ),
      );

    case "settleAmount":
      return updateRow(state, action.file, action.row, (row, file) => {
        const settled = withConfirmation(withShownAmount(row, file.currency), file.currency);
        return settled.draft.amount === row.draft.amount ? row : settled;
      });

    case "setDetails":
      return updateRow(state, action.file, action.row, (row, file) =>
        applyDetails(row, file.currency, action.details, defaultSavingsAccountId),
      );

    case "setDetailsMany":
      return [...Map.groupBy(action.rows, ({ file }) => file)].reduce(
        (next, [file, places]) =>
          updateRows(
            next,
            file,
            places.map(({ row }) => row),
            (row, { currency }) =>
              applyDetails(row, currency, action.details, defaultSavingsAccountId),
          ),
        state,
      );

    case "replaceFile":
      return updateFile(state, action.file, (file) =>
        file.phase === "reviewing" ? readAgain(action.staged, file, defaultSavingsAccountId) : file,
      );

    case "replaceAll":
      return reviewFiles(
        action.staged,
        action.defaultSavingsAccountId,
        new Map(state.files.map((file) => [file.sourceIndex, file])),
      );

    case "rereadFailed":
      return updateFile(state, action.file, (file) =>
        file.phase === "reviewing" ? { ...file, rereadError: action.message } : file,
      );

    case "setDefaultSavings":
      return {
        defaultSavingsAccountId: action.savingsAccountId,
        files: state.files.map((file) =>
          file.phase !== "reviewing"
            ? file
            : {
                ...file,
                outcome: null,
                rows: file.rows.map((row) =>
                  row.details.type === "savings"
                    ? {
                        ...row,
                        problem: reviewRowProblem(
                          row.draft,
                          row.details,
                          file.currency,
                          action.savingsAccountId,
                        ),
                      }
                    : row,
                ),
              },
        ),
      };

    case "setPhase":
      return updateFile(state, action.file, (file) => ({
        ...file,
        phase: action.phase,
        outcome: action.outcome ?? null,
      }));
  }
}
