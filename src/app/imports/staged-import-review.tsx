"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useMemo, useReducer, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

import { FocusKeeper } from "../../components/focus-keeper";
import { PageSection } from "../../components/page-section";
import { Select, type SelectHandle } from "../../components/select";
import type { KnownStatementAccount } from "../../domain/account-match";
import { openingOfFirstStatement } from "../../domain/bank-balance";
import {
  linkReviewAssertions,
  withOpeningBalance,
  type AssertionLinkSnapshot,
} from "../../domain/import-assertions";
import {
  choicesForShortfalls,
  overflowDemands,
  type OverflowTarget,
  type PendingOverflow,
} from "../../domain/import-overflow";
import {
  emptyFilePlan,
  isFileRecorded,
  isFileToImport,
  planReview,
} from "../../domain/import-review";
import {
  defaultSavingsAccountId,
  isSelectableSavingsAccount,
  savingsAccountsWithStatements,
} from "../../domain/import-savings";
import type { AccountRef, OverflowAccount } from "../../domain/overflow";
import type { EmptyAccount } from "../../ledger/accounts";
import type { EnteredPaymentEntry } from "../../ledger/planned-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import { FORM_CLASS, FormField, FormRow } from "../form-field";
import { AccountMismatchNotices } from "./account-mismatch";
import {
  choiceKey,
  enteredMatchesOf,
  NO_ENTERED_CHOICES,
  replacedMovementsByFile,
  settleEnteredChoices,
  type EnteredChoices,
  type EnteredMatch,
} from "./entered-payments";
import { EnteredPaymentsPanel } from "./entered-payments-panel";
import type {
  ColumnChoiceFields,
  ImportAccountOption,
  ImportCategoryOption,
  StagedFile,
} from "./import-form-data";
import { ImportResult, isRecordedFile } from "./import-result";
import { LabelChoices, type ChosenPlace } from "./label-choices";
import { groupByLabel, isUndecided } from "./label-groups";
import { OpeningChoice } from "./opening-choice";
import { OverflowPrompt } from "./overflow-prompt";
import { PlannedMatchesPanel } from "./planned-matches-panel";
import { rereadFile } from "./reread-file";
import { FileDetails } from "./review-file";
import {
  accountMismatches,
  importBlockers,
  importOrder,
  initReview,
  NOTHING_RECORDED,
  parseOptionalId,
  reviewReducer,
  type Outcome,
} from "./review-state";
import type { NextAccount } from "./review-session";
import { ReviewSummary } from "./review-summary";
import { commitStagedFileAction } from "./stage-actions";
import type { RowLookups } from "./staged-row-editor";
import {
  reviewTransfers,
  withLinkedRows,
  withTransferChoices,
  type TransferChoices,
} from "./transfer-links";
import { TransferLinksPanel } from "./transfer-links-panel";

interface ReviewBodyProps {
  files: StagedFile[];
  /** Changes with every reading of all the files: the review then follows the new rows. */
  batch: number;
  accountId: number;
  /** The account the files were given to on the sorting page: their own account is not checked again. */
  settledAccountId: number | null;
  accounts: ImportAccountOption[];
  categories: ImportCategoryOption[];
  /** The balances as they were when the files were read: what the first file is planned from. */
  overflowAccounts: OverflowAccount<AccountRef>[];
  /** The balances as stored: what each file needs is read from them, not from the choices made. */
  storedOverflowAccounts: OverflowAccount<AccountRef>[];
  /** The assertions and movements as they were when the files were read: what each file is compared with. */
  assertionSnapshot: AssertionLinkSnapshot;
  /** The entries marked as paid when the files were read: a bank row may replace one. */
  enteredPayments: readonly EnteredPaymentEntry[];
  /** The recorded movements when the files were read: a row may be the other side of one. */
  transferCandidates: readonly TransferCandidate[];
  /** The accounts without a movement when the files were read: the first statement may open one. */
  emptyAccounts: readonly EmptyAccount[];
  /** The accounts that had imported statements when the files were read: savings rows may count them twice. */
  accountsWithImports: readonly number[];
  /** The account of each statement number recorded when the files were read. */
  knownAccounts: readonly KnownStatementAccount[];
  isReading: boolean;
  accountSelectRef: RefObject<SelectHandle | null>;
  onAccountChange: (accountId: number) => void;
  /** What the user chose for the accounts whose surplus has nowhere to go: kept until a file is imported. */
  overflowChoices: readonly PendingOverflow[];
  /** An overflow account was chosen for a savings account: the plan follows it, nothing is saved yet. */
  onOverflowChosen: (accountId: number, target: OverflowTarget) => void;
  /** Reads a file again with the columns the user chose; `sourceIndex` is its place among the files chosen. */
  onRestage: (sourceIndex: number, choices: ColumnChoiceFields) => Promise<StagedFile>;
  /** Leaves the review: what was not imported is dropped. */
  onLeave: () => void;
  /** The account to review after this one; null at the last one. */
  next: NextAccount | null;
  /** Every file of the review is imported. */
  onFinished: () => void;
}

function ReviewBody({
  files: stagedFiles,
  batch,
  accountId,
  settledAccountId,
  accounts,
  categories,
  overflowAccounts,
  storedOverflowAccounts,
  assertionSnapshot,
  enteredPayments,
  transferCandidates,
  emptyAccounts,
  accountsWithImports,
  knownAccounts,
  isReading,
  accountSelectRef,
  onAccountChange,
  overflowChoices,
  onOverflowChosen,
  onRestage,
  onLeave,
  next,
  onFinished,
}: ReviewBodyProps) {
  const t = useTranslations("imports.staged");
  const accountSelectId = useId();
  const savingsSelectId = useId();
  const undoNoteId = useId();

  const currency = accounts.find((account) => account.id === accountId)?.currency ?? "";
  const receiving = useMemo(() => ({ id: accountId, currency }), [accountId, currency]);
  const [state, dispatch] = useReducer(reviewReducer, stagedFiles, (staged) =>
    initReview(staged, defaultSavingsAccountId(accounts, receiving)),
  );
  // All the files were read again (another account): what the user corrected follows its line.
  const [seenBatch, setSeenBatch] = useState(batch);
  // The replacement choices of each file, by its position.
  const [enteredChoices, setEnteredChoices] = useState<ReadonlyMap<number, EnteredChoices>>(
    new Map(),
  );
  const [transferChoices, setTransferChoices] = useState<TransferChoices>(new Map());
  // The labels classified by hand, and whether the next imports take their category.
  const [chosenLabels, setChosenLabels] = useState<ReadonlyMap<string, ChosenPlace>>(new Map());
  const [isRemembered, setIsRemembered] = useState(true);
  const [isOpeningTaken, setIsOpeningTaken] = useState(true);
  // The files of another account to import into the chosen one all the same. By file: one taken
  // back after the box was checked has not been confirmed.
  const [confirmedFiles, setConfirmedFiles] = useState<readonly number[]>([]);
  // The opening balance an imported file wrote: it stays in the account when that file is undone.
  const [recordedOpening, setRecordedOpening] = useState<number | null>(null);
  if (seenBatch !== batch) {
    setSeenBatch(batch);
    setEnteredChoices(new Map());
    setTransferChoices(new Map());
    setIsOpeningTaken(true);
    setConfirmedFiles([]);
    setRecordedOpening(null);
    dispatch({
      type: "replaceAll",
      staged: stagedFiles,
      defaultSavingsAccountId: defaultSavingsAccountId(accounts, receiving),
    });
  }

  const savingsAccounts = useMemo(
    () =>
      accounts
        .filter((account) => isSelectableSavingsAccount(receiving, account))
        .map(({ id, name }) => ({ id, name })),
    [accounts, receiving],
  );
  const accountNames = useMemo(
    () => new Map(accounts.map((account): [number, string] => [account.id, account.name])),
    [accounts],
  );
  const { defaultSavingsAccountId: savingsAccountId } = state;
  const lookups = useMemo<RowLookups>(
    () => ({
      categories,
      savingsAccounts,
      defaultSavingsName:
        savingsAccountId === null ? null : (accountNames.get(savingsAccountId) ?? null),
    }),
    [categories, savingsAccounts, accountNames, savingsAccountId],
  );

  const transfers = useMemo(
    () =>
      reviewTransfers(state.files, { accountId, currency }, transferCandidates, transferChoices),
    [state.files, accountId, currency, transferCandidates, transferChoices],
  );
  // The files as they will be recorded. The reducer keeps the rows without their links, so that
  // unlinking one brings back what the user had chosen for it.
  const files = useMemo(
    () => withLinkedRows(state.files, transfers, accountNames),
    [state.files, transfers, accountNames],
  );

  // An entry an earlier file replaces is not offered by the next ones.
  const entered = useMemo(() => {
    const taken = new Set<number>();
    return files.map((file, index) => {
      if (!isFileRecorded(file)) return { matches: [], settled: NO_ENTERED_CHOICES };
      const matches = enteredMatchesOf(
        file.rows,
        { accountId, currency, defaultSavingsAccountId: savingsAccountId },
        enteredPayments,
        new Set(taken),
      );
      const settled = settleEnteredChoices(
        matches,
        enteredChoices.get(index) ?? new Map(),
        (rowId) => file.rows[rowId]?.line ?? -1,
      );
      for (const { entryId } of settled.replacements) taken.add(entryId);
      return { matches, settled };
    });
  }, [files, accountId, currency, savingsAccountId, enteredPayments, enteredChoices]);
  function chooseEntered(fileIndex: number, match: EnteredMatch, entryId: number | null) {
    const line = files[fileIndex]?.rows[match.rowId]?.line ?? -1;
    setEnteredChoices((previous) =>
      new Map(previous).set(
        fileIndex,
        new Map(previous.get(fileIndex)).set(choiceKey(line, match), entryId),
      ),
    );
  }
  const replacedByEachFile = useMemo(
    () =>
      replacedMovementsByFile(
        entered.map(({ settled }) => settled),
        enteredPayments,
      ),
    [entered, enteredPayments],
  );
  const plans = useMemo(
    () =>
      planReview(
        files,
        {
          accountId,
          currency,
          defaultSavingsAccountId: savingsAccountId,
          accounts: overflowAccounts,
        },
        replacedByEachFile,
      ),
    [files, accountId, currency, savingsAccountId, overflowAccounts, replacedByEachFile],
  );
  const mismatches = useMemo(
    () =>
      accountId === settledAccountId
        ? []
        : accountMismatches(files, accountId, accounts, knownAccounts),
    [files, accountId, settledAccountId, accounts, knownAccounts],
  );
  const mismatchedFiles = mismatches.flatMap((mismatch) => mismatch.files);
  const isAccountConfirmed = mismatchedFiles.every((file) => confirmedFiles.includes(file));
  const done = files.filter(({ phase }) => phase === "done");
  const emptyAccount = emptyAccounts.find(({ id }) => id === accountId);
  const hasImported = done.length > 0;
  const receivingName = accountNames.get(accountId) ?? "";
  const opening = useMemo(
    () =>
      emptyAccount === undefined || hasImported
        ? null
        : openingOfFirstStatement(
            files.map((file) => ({ ...file, isRecorded: isFileRecorded(file) })),
          ),
    [emptyAccount, hasImported, files],
  );
  const takenOpening = isOpeningTaken ? opening : null;
  const linkedOpening = takenOpening?.balance.amount ?? recordedOpening;
  const linkedSnapshot = useMemo(
    () =>
      linkedOpening === null
        ? assertionSnapshot
        : withOpeningBalance(assertionSnapshot, accountId, linkedOpening),
    [assertionSnapshot, accountId, linkedOpening],
  );
  // Computed from the plans of the review, so that the figures agree with what the import records.
  const assertionLinks = useMemo(
    () =>
      linkReviewAssertions(
        files,
        plans,
        linkedSnapshot,
        { accountId, currency },
        replacedByEachFile,
      ),
    [files, plans, linkedSnapshot, accountId, currency, replacedByEachFile],
  );
  const demands = useMemo(
    () => overflowDemands(plans.map(({ shortfalls }) => shortfalls)),
    [plans],
  );
  // Read on the stored balances: a choice already made would hide the need it answers.
  // Without a choice the stored balances are the shown ones, so the plan is reused.
  const storedPlans = useMemo(
    () =>
      overflowChoices.length === 0
        ? plans
        : planReview(
            files,
            {
              accountId,
              currency,
              defaultSavingsAccountId: savingsAccountId,
              accounts: storedOverflowAccounts,
            },
            replacedByEachFile,
          ),
    [
      plans,
      overflowChoices.length,
      files,
      accountId,
      currency,
      savingsAccountId,
      storedOverflowAccounts,
      replacedByEachFile,
    ],
  );
  const accountsCountedTwice = savingsAccountsWithStatements(
    plans.filter((_, index) => files[index] !== undefined && isFileToImport(files[index])),
    accountsWithImports,
  ).map((id) => ({ id, name: accountNames.get(id) ?? t("unknownAccount") }));
  const groups = useMemo(() => groupByLabel(files, savingsAccountId), [files, savingsAccountId]);

  // Index of the file being read again with other columns.
  const [restaging, setRestaging] = useState<number | null>(null);
  // "2 of 12" while the files are recorded one after the other; null otherwise.
  const [importing, setImporting] = useState<{ current: number; total: number } | null>(null);
  const isBusy = isReading || restaging !== null || importing !== null;

  const restagedText =
    restaging === null
      ? null
      : t("reading", {
          current: restaging + 1,
          total: files.length,
          name: files[restaging]?.fileName ?? "",
        });

  // Resolves to false when the file could not be read again: it then keeps its
  // rows, says why, and is not imported until a reading succeeds.
  async function restageFile(fileIndex: number, choices: ColumnChoiceFields): Promise<boolean> {
    const file = files[fileIndex];
    if (file === undefined) return false;
    setRestaging(fileIndex);
    try {
      return await rereadFile(fileIndex, () => onRestage(file.sourceIndex, choices), dispatch);
    } finally {
      setRestaging(null);
    }
  }

  const summaryHeadingRef = useRef<HTMLHeadingElement>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const isFocusDue = useRef(false);
  // The import button leaves with the last file: the focus goes to what was recorded.
  useEffect(() => {
    if (importing !== null || !isFocusDue.current) return;
    isFocusDue.current = false;
    (resultHeadingRef.current ?? summaryHeadingRef.current)?.focus();
  }, [importing]);

  // The button leaves with its notice, and the summary with the last file to import.
  function leaveOut(indexes: readonly number[]) {
    flushSync(() => {
      for (const file of indexes) dispatch({ type: "setPhase", file, phase: "cancelled" });
    });
    (summaryHeadingRef.current ?? resultHeadingRef.current)?.focus();
  }

  /** Resolves to whether the file is recorded: the next ones are planned after it. */
  async function importFile(index: number): Promise<boolean> {
    const file = files[index];
    if (file === undefined) return false;
    dispatch({ type: "setPhase", file: index, phase: "importing" });
    const labels = new Set(
      groups
        .filter(({ key }) => isRemembered && chosenLabels.has(key))
        .flatMap(({ rows }) =>
          rows.flatMap((place) =>
            place.file === index ? (file.rows[place.row]?.draft.label ?? []) : [],
          ),
        ),
    );
    const settle = (isDone: boolean, outcome: Outcome) => {
      dispatch({
        type: "setPhase",
        file: index,
        phase: isDone ? "done" : "reviewing",
        outcome,
      });
      return isDone;
    };
    const linked = transfers.filter((entry) => entry.file === index && entry.chosenId !== null);
    const fileOpening =
      takenOpening?.fileIndex === index
        ? { amount: takenOpening.balance.amount, date: takenOpening.openingDate }
        : null;
    try {
      const { status, message, warnings, issues, batchId, endDate, importedCount, replacedCount } =
        await commitStagedFileAction({
          accountId,
          fileName: file.fileName,
          format: file.format ?? "csv",
          mapping: file.mapping,
          accountFingerprint: file.account?.fingerprint ?? null,
          savingsAccountId,
          drafts: file.rows.map((row) => ({ ...row.draft, details: row.details })),
          overflowChoices: choicesForShortfalls(
            overflowChoices,
            storedPlans[index]?.shortfalls ?? [],
          ),
          opening: fileOpening,
          replacements: entered[index]?.settled.replacements ?? [],
          transferLinks: linked.flatMap(({ row, chosenId }) =>
            chosenId === null ? [] : [{ index: row, counterpartId: chosenId }],
          ),
          rememberedLabels: [...labels],
        });
      if (status === "done" && fileOpening !== null) setRecordedOpening(fileOpening.amount);
      return settle(status === "done", {
        message,
        warnings,
        issues,
        batchId,
        endDate,
        importedCount,
        replacedCount,
        transfers: status === "done" ? linked : [],
      });
    } catch (error) {
      console.error("Staged import failed", error);
      return settle(false, { ...NOTHING_RECORDED, message: t("importFailed") });
    }
  }

  // In the order of the dates, each file planned from the balances the one before leaves: the
  // first one refused stops the others.
  async function importAll() {
    const indexes = importOrder(files);
    let isEveryFileDone = true;
    for (const [position, index] of indexes.entries()) {
      setImporting({ current: position + 1, total: indexes.length });
      isEveryFileDone = await importFile(index);
      if (!isEveryFileDone) break;
    }
    if (isEveryFileDone) onFinished();
    isFocusDue.current = true;
    setImporting(null);
  }

  const filesHeadingId = useId();
  const reviewed = files.filter(({ phase }) => phase === "reviewing");
  const failed = files.filter(({ phase }) => phase === "failed");
  const readable = files.length - failed.length;
  const isResultShown = done.length > 0 && importing === null;
  // Once everything is recorded, only what could not be read still needs the summary.
  const isSummaryShown = reviewed.length > 0 || importing !== null || !isResultShown;
  const needsDefaultSavings = reviewed.some(({ rows }) =>
    rows.some(
      ({ details, isDuplicate }) =>
        details.type === "savings" && details.savingsAccountId === null && !isDuplicate,
    ),
  );
  const fileBlockers = files.flatMap((file, index) => {
    const settled = entered[index]?.settled ?? NO_ENTERED_CHOICES;
    return importBlockers(file, settled).map((blocker) =>
      t(`blockers.${blocker}`, {
        name: file.fileName,
        count:
          blocker === "rowsToFix"
            ? file.rows.filter(({ problem }) => problem !== null).length
            : settled.unsettledCount,
      }),
    );
  });
  // The ledger would refuse a surplus that fits nowhere: the choice is asked before.
  const blockers = [
    ...(isAccountConfirmed ? [] : [t("blockers.wrongAccount")]),
    ...fileBlockers,
    ...demands.map(({ accountId: id }) =>
      t("blockers.overflowToChoose", {
        account: accounts.find((account) => account.id === id)?.name ?? t("unknownAccount"),
      }),
    ),
  ];

  return (
    <>
      <div role="status" className="sr-only">
        {importing === null ? restagedText : t("importingFile", importing)}
      </div>
      {isResultShown ? (
        <ImportResult
          files={done}
          currency={currency}
          isLast={reviewed.length === 0}
          isBusy={isBusy}
          next={next}
          onLeave={onLeave}
          headingRef={resultHeadingRef}
        />
      ) : null}
      {isSummaryShown ? (
        <ReviewSummary
          files={files}
          currency={currency}
          accountsCountedTwice={accountsCountedTwice}
          blockers={blockers}
          undecidedCount={groups
            .filter(isUndecided)
            .reduce((count, { rows }) => count + rows.length, 0)}
          isBusy={isBusy}
          isImporting={importing !== null}
          onImport={importAll}
          next={next}
          onLeave={onLeave}
          headingRef={summaryHeadingRef}
        >
          <div className={FORM_CLASS}>
            <FormRow>
              <FormField id={accountSelectId} label={t("receivingAccount")}>
                <Select
                  id={accountSelectId}
                  ref={accountSelectRef}
                  value={accountId}
                  // The files already recorded stay in their account.
                  disabled={isBusy || hasImported}
                  onChange={(event) => onAccountChange(Number(event.currentTarget.value))}
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              {needsDefaultSavings ? (
                <FormField id={savingsSelectId} label={t("savingsAccount")}>
                  <Select
                    id={savingsSelectId}
                    value={savingsAccountId ?? ""}
                    disabled={isBusy}
                    onChange={(event) =>
                      dispatch({
                        type: "setDefaultSavings",
                        savingsAccountId: parseOptionalId(event.currentTarget.value),
                      })
                    }
                  >
                    <option value="">{t("noSavingsAccount")}</option>
                    {savingsAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
              ) : null}
            </FormRow>
            <AccountMismatchNotices
              mismatches={mismatches}
              files={files}
              accountNames={accountNames}
              receivingName={receivingName}
              // The files already recorded stay in their account.
              canChangeAccount={!hasImported}
              isConfirmed={isAccountConfirmed}
              isBusy={isBusy}
              onAccountChange={onAccountChange}
              onLeaveOut={leaveOut}
              onConfirmedChange={(isConfirmed) =>
                setConfirmedFiles(isConfirmed ? mismatchedFiles : [])
              }
            />
            {opening === null || emptyAccount === undefined ? null : (
              <OpeningChoice
                balance={opening.balance}
                fileName={files[opening.fileIndex]?.fileName ?? ""}
                currency={currency}
                replacedBalance={recordedOpening ?? emptyAccount.openingBalance}
                isTaken={isOpeningTaken}
                isBusy={isBusy}
                onTakenChange={setIsOpeningTaken}
              />
            )}
          </div>
        </ReviewSummary>
      ) : null}

      <TransferLinksPanel
        files={files}
        transfers={transfers}
        receivingName={receivingName}
        currency={currency}
        isBusy={isBusy}
        onChoose={(choices) =>
          setTransferChoices((previous) => withTransferChoices(previous, state.files, choices))
        }
      />

      <OverflowPrompt
        demands={demands}
        accounts={accounts}
        receivingAccountId={accountId}
        isBusy={isBusy}
        onChosen={onOverflowChosen}
      />

      {files.map((file, index) => {
        const { matches, settled } = entered[index] ?? { matches: [], settled: NO_ENTERED_CHOICES };
        return file.phase !== "reviewing" || matches.length === 0 ? null : (
          <EnteredPaymentsPanel
            key={`${batch}-${file.sourceIndex}`}
            matches={matches}
            rows={file.rows}
            currency={currency}
            settled={settled}
            isBusy={isBusy}
            onChoose={(match, entryId) => chooseEntered(index, match, entryId)}
            undoNoteId={`${undoNoteId}-${index}`}
            fileName={readable > 1 ? file.fileName : null}
          />
        );
      })}

      {isResultShown
        ? done
            .filter(isRecordedFile)
            .map(({ outcome }) => (
              <PlannedMatchesPanel
                key={outcome.batchId}
                batchId={outcome.batchId}
                currency={currency}
              />
            ))
        : null}

      {groups.length === 0 ? null : (
        <LabelChoices
          groups={groups}
          currency={currency}
          lookups={lookups}
          isBusy={isBusy}
          chosen={chosenLabels}
          onChosenChange={setChosenLabels}
          isRemembered={isRemembered}
          onRememberedChange={setIsRemembered}
          dispatch={dispatch}
        />
      )}

      {readable === 0 ? null : (
        <PageSection id={filesHeadingId} heading={t("files", { count: readable })} takesFocus card>
          {/* The undo button leaves with the import it removed. */}
          <FocusKeeper
            ids={done.filter(isRecordedFile).map(({ outcome }) => String(outcome.batchId))}
            headingId={filesHeadingId}
          >
            <div className="@container -mt-2 -mb-3 flex flex-col divide-y divide-divider">
              {files.map((file, index) =>
                file.phase === "failed" ? null : (
                  <FileDetails
                    key={`${batch}-${file.sourceIndex}`}
                    file={file}
                    fileIndex={index}
                    plan={plans[index] ?? emptyFilePlan()}
                    assertionLinks={assertionLinks[index] ?? null}
                    accountNames={accountNames}
                    lookups={lookups}
                    isBusy={isBusy}
                    isImporting={importing !== null}
                    canBeLeftOut={readable > 1}
                    onChangeColumns={(choices) => restageFile(index, choices)}
                    onUndone={(message) =>
                      dispatch({
                        type: "setPhase",
                        file: index,
                        phase: "cancelled",
                        outcome: { ...NOTHING_RECORDED, message },
                      })
                    }
                    dispatch={dispatch}
                  />
                ),
              )}
            </div>
          </FocusKeeper>
        </PageSection>
      )}
    </>
  );
}

type StagedImportReviewProps = Omit<ReviewBodyProps, "isReading" | "accountSelectRef"> & {
  /** Translated progress while the files are read again; null otherwise. */
  readingText: string | null;
};

/**
 * What an import would record, then what it recorded. Nothing is written before the one import
 * button, the overflow accounts chosen here included; leaving the page drops what was not.
 */
export function StagedImportReview({
  batch,
  readingText,
  onAccountChange,
  ...body
}: StagedImportReviewProps) {
  const accountSelectRef = useRef<SelectHandle>(null);
  // The batch shown when the user changed the account; null when no change awaits its reading.
  const accountChangedAtBatch = useRef<number | null>(null);
  const isReading = readingText !== null;

  useEffect(() => {
    // Rereading disables the select and replaces the body: the focus would fall on
    // the page (WCAG 2.4.3), so it is given back once the new body is ready.
    if (isReading || accountChangedAtBatch.current === null) return;
    if (accountChangedAtBatch.current === batch) return;
    accountChangedAtBatch.current = null;
    accountSelectRef.current?.focus();
  }, [batch, isReading]);

  return (
    // The queries inside measure the column of the page, not the window.
    <div className="@container">
      <div role="status" className="text-caption text-text-muted not-empty:pb-4">
        {readingText === null ? null : <p>{readingText}</p>}
      </div>
      <div className="flex flex-col gap-6 max-[761px]:gap-4">
        <ReviewBody
          {...body}
          batch={batch}
          isReading={isReading}
          accountSelectRef={accountSelectRef}
          onAccountChange={(accountId) => {
            accountChangedAtBatch.current = batch;
            onAccountChange(accountId);
          }}
        />
      </div>
    </div>
  );
}
