"use server";

import { getLocale, getTimeZone, getTranslations } from "next-intl/server";

import { readBankBalance, statementGap } from "../../domain/bank-balance";
import { amountTextForType, readImportDraft, type DraftReading } from "../../domain/import-draft";
import { ImportParseError } from "../../domain/import-row";
import { firstMovementDate } from "../../domain/import-savings";
import { withKnownLabels, type TypedStagedRow } from "../../domain/import-staging";
import { messageRef } from "../../domain/message";
import { formatAmount } from "../../domain/money";
import { formatCalendarDate, todayIn } from "../../i18n/dates";
import { BYTES_PER_MEGABYTE } from "../../i18n/file-size";
import { AccountValidationError } from "../../domain/account";
import { AccountNotFoundError, getAccount } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { listApplicableRules } from "../../ledger/categorization-rules";
import { getBatchEndDate, rememberLabels } from "../../ledger/import-checks";
import { listSavingsLabels } from "../../ledger/import-history";
import { findDuplicateRows } from "../../ledger/imports";
import { commitDrafts } from "../../ledger/staged-import";
import { getTypeVocabulary } from "../../ledger/type-vocabulary";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { flashError } from "../feedback/flash";
import { getTranslator } from "../translator";
import {
  commitRequestSchema,
  MAX_FILE_NAME_LENGTH,
  type CommitStagedRequest,
} from "./commit-request";
import { describeImportIssue } from "./describe-issues";
import {
  failedStagedFile,
  readColumnChoices,
  readMappingFields,
  MAX_IMPORT_FILE_BYTES,
  type CommitStagedState,
  type StagedFile,
} from "./import-form-data";
import { readImportFile } from "./read-file";
import { readStatementAccount } from "./read-statement-account";
import { stageStatement } from "./stage-statement";

const WARNING_COUNT = 20;

/** What a commit that records nothing reports, beside its status and its message. */
const NOTHING_RECORDED: Omit<CommitStagedState, "status" | "message"> = {
  warnings: [],
  problems: [],
  issues: [],
  batchId: null,
  endDate: null,
  importedCount: 0,
  replacedCount: 0,
  linkedCount: 0,
};

/**
 * Reads one file of a multi-file import and records nothing. The browser calls
 * this once per file, in turn: a file that cannot be read does not stop the
 * next one, and each request stays under the upload limit.
 */
export async function stageFileAction(formData: FormData): Promise<StagedFile> {
  await requireSession();
  const [t, translate] = await Promise.all([getTranslations("imports"), getTranslator()]);
  const file = formData.get("file");
  const fileName = file instanceof File ? file.name.slice(0, MAX_FILE_NAME_LENGTH) : "";
  const failed = (message: string, options?: { needsMapping?: boolean }): StagedFile =>
    failedStagedFile(fileName, message, options);

  const accountId = Number(formData.get("accountId"));
  if (!Number.isInteger(accountId) || accountId < 1) {
    return failed(t("accountRequired"));
  }
  if (!(file instanceof File) || file.size === 0) return failed(t("fileEmpty"));
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return failed(t("fileTooLarge", { max: MAX_IMPORT_FILE_BYTES / BYTES_PER_MEGABYTE }));
  }

  try {
    const { currency, categories, vocabulary, known } = withDatabase((db) => ({
      currency: getAccount(db, accountId).currency,
      categories: listCategories(db),
      vocabulary: getTypeVocabulary(db),
      known: {
        savingsAccounts: listSavingsLabels(db, accountId),
        rules: listApplicableRules(db),
        accountId,
      },
    }));
    const fileText = await readImportFile(await file.arrayBuffer());
    const { balances } = fileText;

    const statement = stageStatement(fileText.text, fileText.format, {
      fileName,
      accountId,
      currency,
      categories,
      vocabulary,
      columns: readColumnChoices(formData),
      mapping: readMappingFields(formData),
    });
    if (statement.status === "mappingNeeded") {
      return failed(t("staged.mappingNeeded"), { needsMapping: true });
    }
    if (statement.status === "yearMissing") {
      return failed(t("staged.yearMissing"));
    }

    const rows = withKnownLabels(statement.rows, known);
    const readings = readRows(rows, currency);
    const isDuplicate = duplicateFlags(accountId, rows, readings);
    const bankBalances = {
      opening: readBankBalance(balances?.opening ?? null, currency),
      closing: readBankBalance(balances?.closing ?? null, currency) ?? statement.balance,
    };
    return {
      fileName,
      status: "ready",
      message: "",
      format: statement.format,
      mapping: statement.mapping,
      currency,
      firstDate: firstMovementDate(rows.map((row) => row.draft.date)),
      needsMapping: false,
      columns: statement.columns,
      rows: rows.map((row, index) => ({ ...row, isDuplicate: isDuplicate[index] ?? false })),
      balances: bankBalances,
      statementGap: readings.every((reading) => reading.ok)
        ? statementGap(
            bankBalances,
            readings.map((reading) => reading.row.amount),
          )
        : null,
      account: readStatementAccount(fileText),
    };
  } catch (error) {
    if (error instanceof ImportParseError) {
      const message = translate(error.ref);
      return failed(
        error.line === null ? message : t("problemAtLine", { line: error.line, message }),
      );
    }
    if (error instanceof AccountNotFoundError) {
      return failed(translate({ key: "accountGone" }));
    }
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Import staging failed", error);
    return failed(translate(messageRef("importFailed")));
  }
}

// Read on the amount the review shows and the import records.
function readRows(staged: readonly TypedStagedRow[], currency: string): DraftReading[] {
  return staged.map(({ draft, details }) =>
    readImportDraft(
      { ...draft, amount: amountTextForType(draft.amount, details.type, currency) },
      currency,
    ),
  );
}

// A row the file gives unreadably cannot be compared yet: it is not flagged.
function duplicateFlags(
  accountId: number,
  staged: readonly TypedStagedRow[],
  readings: readonly DraftReading[],
): boolean[] {
  const rows = readings.flatMap((reading, index) =>
    reading.ok ? [{ ...reading.row, details: staged[index]?.details }] : [],
  );
  const flags = withDatabase((db) => findDuplicateRows(db, { accountId, rows }));

  let next = 0;
  return readings.map((reading) => (reading.ok ? (flags[next++] ?? false) : false));
}

// The file is already recorded: a failure here is told, and does not undo it.
function rememberBatchLabels(batchId: number | null, labels: readonly string[]): boolean {
  if (batchId === null || labels.length === 0) return true;
  try {
    withDatabase((db) => rememberLabels(db, batchId, labels));
    return true;
  } catch (error) {
    console.error("Remembering the labels of an import failed", error);
    return false;
  }
}

/**
 * Records one reviewed file, as the user left it. This is the only moment
 * anything is written. Every text is read again: the browser is not trusted.
 */
export async function commitStagedFileAction(
  request: CommitStagedRequest,
): Promise<CommitStagedState> {
  await requireSession();
  const [t, issuesT, translate, locale, timeZone] = await Promise.all([
    getTranslations("imports"),
    getTranslations("imports.staged.issues"),
    getTranslator(),
    getLocale(),
    getTimeZone(),
  ]);
  const fail = (message: string): CommitStagedState => ({
    ...NOTHING_RECORDED,
    status: "error",
    message,
  });

  const parsed = commitRequestSchema.safeParse(request);
  if (!parsed.success) return fail(translate(messageRef("importFailed")));
  const { savingsAccountId, overflowChoices, opening, rememberedLabels, ...file } = parsed.data;

  try {
    const now = new Date();
    const today = todayIn(timeZone, now);
    const { currency, outcome, endDate } = withDatabase((db) => {
      const outcome = commitDrafts(db, {
        ...file,
        savingsAccountId: savingsAccountId ?? undefined,
        now,
        today,
        overflow: { choices: overflowChoices, openingDate: today },
        opening: opening ?? undefined,
      });
      return {
        currency: getAccount(db, file.accountId).currency,
        outcome,
        endDate:
          outcome.status === "done" && outcome.batchId !== null
            ? getBatchEndDate(db, outcome.batchId)
            : null,
      };
    });
    if (outcome.status === "invalid") {
      return {
        ...NOTHING_RECORDED,
        status: "invalid",
        message: t("staged.stillInvalid", { count: outcome.problems.length }),
        problems: outcome.problems,
      };
    }

    if (outcome.status === "blocked") {
      const say = {
        t: issuesT,
        translate,
        locale,
        currency,
        rows: file.drafts,
      };
      return {
        ...NOTHING_RECORDED,
        status: "blocked",
        message: t("staged.blocked"),
        issues: outcome.issues.map((issue) => describeImportIssue(issue, say)),
      };
    }

    const isRemembered = rememberBatchLabels(outcome.batchId, rememberedLabels);
    refreshData();
    const warnings = outcome.ceilingWarnings.slice(0, WARNING_COUNT).map((warning) =>
      t("ceilingWarning", {
        label: warning.label,
        date: formatCalendarDate(warning.date, locale),
        excess: formatAmount(warning.excess, currency, locale),
      }),
    );
    if (outcome.accountArchived) warnings.push(t("archivedWarning"));
    if (!isRemembered) warnings.push(t("labelsNotRemembered"));
    return {
      status: "done",
      message:
        outcome.newCount === 0
          ? t("nothingToImport")
          : t("imported", {
              imported: outcome.newCount,
              matched: outcome.matchedCount,
              duplicates: outcome.duplicateCount,
            }),
      warnings,
      problems: [],
      issues: [],
      batchId: outcome.batchId,
      endDate,
      importedCount: outcome.newCount,
      replacedCount: outcome.replacedCount,
      linkedCount: outcome.linkedCount,
    };
  } catch (error) {
    if (error instanceof AccountNotFoundError) {
      return fail(translate({ key: "accountGone" }));
    }
    // An overflow account the ledger refuses: the file was not recorded.
    if (error instanceof AccountValidationError) return fail(translate(error.ref));
    // Unexpected failures are logged with their detail, the user sees a generic message.
    console.error("Staged import failed", error);
    const ref = messageRef("importFailed");
    await flashError(ref);
    return fail(translate(ref));
  }
}
