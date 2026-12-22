"use client";

import { CheckCircle, FileText } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import type { RefObject } from "react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { buttonClass, WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { Checkbox } from "../../components/checkbox";
import { Icon } from "../../components/icon";
import { Notice } from "../../components/notice";
import type { AssertionLinks } from "../../domain/import-assertions";
import type { RowDetails } from "../../domain/import-draft";
import {
  isPendingAccount,
  pendingAccountName,
  type PendingOverflow,
} from "../../domain/import-overflow";
import type { FilePlan } from "../../domain/import-review";
import type { AccountRef } from "../../domain/overflow";
import { FIELD_ERROR_CLASS, FieldErrorContent } from "../form-field";
import type { ColumnChoiceFields, StagedColumns } from "./import-form-data";
import { columnChoicesOf } from "./reread-file";
import { describeSplit } from "./review-text";
import { commitStagedFileAction } from "./stage-actions";
import { RowEditor, type ReviewDispatch, type RowLookups } from "./staged-row-editor";
import {
  canImportFile,
  countRowsToConfirm,
  importBlockers,
  visibleRowIndexes,
  type ImportBlocker,
  type ReviewFile,
} from "./review-state";
import { AssertionLinkPanel } from "./assertion-link-panel";
import type { EnteredMatch, SettledEnteredChoices } from "./entered-payments";
import { EnteredPaymentsPanel } from "./entered-payments-panel";
import { BalanceCheckPanel } from "./balance-check-panel";
import { PlannedMatchesPanel } from "./planned-matches-panel";
import { RuleProposalsPanel } from "./rule-proposals-panel";
import { UndoImportPanel } from "./undo-import-panel";
import { BulkEdit, ColumnRoles } from "./staged-file-tools";
import styles from "./staged-rows.module.css";

/** The zones of the card: split by a rule, never a card inside the card (DESIGN.md section 28). */
const ZONES_CLASS = "flex flex-col gap-6 *:min-w-0";

function RowsTable({
  file,
  fileIndex,
  visible,
  selected,
  onSelect,
  onSelectAllShown,
  splitTexts,
  lookups,
  dispatch,
  regionRef,
}: {
  file: ReviewFile;
  fileIndex: number;
  /** Positions of the rows shown. */
  visible: readonly number[];
  selected: ReadonlySet<number>;
  onSelect: (rowIndex: number, isSelected: boolean) => void;
  onSelectAllShown: (isSelected: boolean) => void;
  splitTexts: ReadonlyMap<number, string>;
  lookups: RowLookups;
  dispatch: ReviewDispatch;
  regionRef: RefObject<HTMLDivElement | null>;
}) {
  const t = useTranslations("imports.staged");
  const imports = useTranslations("imports");
  const caption = t("tableCaption", { name: file.fileName });
  const allRef = useRef<HTMLInputElement>(null);
  const selectedShown = visible.filter((index) => selected.has(index)).length;
  const areAllSelected = visible.length > 0 && selectedShown === visible.length;

  useEffect(() => {
    if (allRef.current !== null) {
      allRef.current.indeterminate = selectedShown > 0 && !areAllSelected;
    }
  }, [selectedShown, areAllSelected]);

  return (
    // The filter gives the focus here when the row that had it leaves the list.
    <div
      ref={regionRef}
      role="region"
      aria-label={caption}
      tabIndex={-1}
      className={`outline-none ${styles.wrap}`}
    >
      {visible.length === 0 ? (
        <p>{t("noRowToConfirm")}</p>
      ) : (
        // Explicit roles: a row is a grid, which takes those of a real table away.
        <div role="table" aria-label={caption}>
          <div role="row" className={styles.head}>
            <div role="columnheader" className={styles.select}>
              <Checkbox
                ref={allRef}
                checked={areAllSelected}
                aria-label={t("selectAllShown", { name: file.fileName })}
                label={<span className={styles.stacked}>{t("selectAllShownVisible")}</span>}
                onChange={(event) => onSelectAllShown(event.currentTarget.checked)}
              />
            </div>
            <div role="columnheader" className={styles.line}>
              {t("row")}
            </div>
            <div role="columnheader">{imports("columns.date")}</div>
            <div role="columnheader">{imports("columns.label")}</div>
            <div role="columnheader" className="text-right">
              {imports("columns.amount")}
            </div>
            <div role="columnheader">{t("columnType")}</div>
            <div role="columnheader">{t("columnCategory")}</div>
            <div role="columnheader">{t("columnPaymentMode")}</div>
            <div role="columnheader">{t("columnSavingsAccount")}</div>
            <div role="columnheader">{t("columnState")}</div>
          </div>
          {visible.map((rowIndex) => {
            const row = file.rows[rowIndex];
            if (row === undefined) return null;
            return (
              <RowEditor
                key={row.line}
                row={row}
                fileIndex={fileIndex}
                rowIndex={rowIndex}
                currency={file.currency}
                splitText={splitTexts.get(rowIndex) ?? null}
                isSelected={selected.has(rowIndex)}
                onSelect={onSelect}
                lookups={lookups}
                dispatch={dispatch}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

interface FileCardProps {
  file: ReviewFile;
  fileIndex: number;
  plan: FilePlan;
  /** What the balance assertions of the period say about the file; null when it is not compared. */
  assertionLinks: AssertionLinks | null;
  /** Name of the earlier file to import or cancel first; null when this one may go. */
  waitFor: string | null;
  accountId: number;
  defaultSavingsAccountId: number | null;
  /** Names of the accounts, to write where a savings row goes. */
  accountNames: ReadonlyMap<number, string>;
  /** The overflow accounts this file needs: saved with the file, or not at all. */
  overflowChoices: readonly PendingOverflow[];
  /** The rows that may be entries marked as paid, with the entries each may replace. */
  enteredMatches: readonly EnteredMatch[];
  /** What the owner chose for those rows, or the proposals. */
  enteredSettled: SettledEnteredChoices;
  onChooseEntered: (match: EnteredMatch, entryId: number | null) => void;
  /** Called with the entries the file replaced once it is recorded: no other file offers them again. */
  onEntriesReplaced: (entryIds: readonly number[]) => void;
  lookups: RowLookups;
  isReading: boolean;
  /** What is being read, as the page says it; null when nothing is. */
  readingText: string | null;
  /** Reads the file again with other columns; resolves to whether the new rows are in. */
  onChangeColumns: (choices: ColumnChoiceFields) => Promise<boolean>;
  dispatch: ReviewDispatch;
}

export function FileCard({
  file,
  fileIndex,
  plan,
  assertionLinks,
  waitFor,
  accountId,
  defaultSavingsAccountId,
  accountNames,
  overflowChoices,
  enteredMatches,
  enteredSettled: settled,
  onChooseEntered,
  onEntriesReplaced,
  lookups,
  isReading,
  readingText,
  onChangeColumns,
  dispatch,
}: FileCardProps) {
  const t = useTranslations("imports.staged");
  const locale = useLocale();
  const headingId = useId();
  const blockersId = useId();
  const readingId = useId();
  const rereadErrorId = useId();
  const undoNoteId = useId();
  const { phase, outcome, rows, columns } = file;

  const problemCount = rows.filter((row) => row.problem !== null).length;
  const duplicateCount = rows.filter((row) => row.problem === null && row.isDuplicate).length;
  const confirmCount = countRowsToConfirm(rows);
  const isLocked = isReading || phase === "importing";

  const [onlyToConfirm, setOnlyToConfirm] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [isUndone, setIsUndone] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => visibleRowIndexes(rows, onlyToConfirm), [rows, onlyToConfirm]);
  // A row hidden by the filter is not reached by a change made to the selection.
  const selectedShown = useMemo(
    () => visible.filter((index) => selected.has(index)),
    [visible, selected],
  );

  const selectRow = useCallback((rowIndex: number, isSelected: boolean) => {
    setBulkMessage(null);
    setSelected((previous) => {
      const next = new Set(previous);
      if (isSelected) next.add(rowIndex);
      else next.delete(rowIndex);
      return next;
    });
  }, []);
  const selectAllShown = (isSelected: boolean) => {
    setBulkMessage(null);
    setSelected((previous) => {
      const next = new Set(previous);
      for (const index of visible) {
        if (isSelected) next.add(index);
        else next.delete(index);
      }
      return next;
    });
  };
  const applyToSelection = (details: Partial<RowDetails>) => {
    dispatch({ type: "setDetailsMany", file: fileIndex, rows: selectedShown, details });
    setBulkMessage(t("bulkApplied", { count: selectedShown.length }));
  };

  // A row that leaves the filter while it has the focus would drop the focus on the page.
  useEffect(() => {
    if (onlyToConfirm && document.activeElement === document.body) {
      regionRef.current?.focus();
    }
  }, [onlyToConfirm, visible.length]);

  async function changeColumns(choices: ColumnChoiceFields) {
    const isRead = await onChangeColumns(choices);
    if (isRead) setSelected(new Set());
  }

  // The button is disabled while the file is read, which drops the focus: it is
  // given back once the reading is over, to the button if the error stays, or to
  // the title of the card when the button is gone.
  const rereadButtonRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isFocusDue = useRef(false);
  useEffect(() => {
    if (isLocked || !isFocusDue.current) return;
    isFocusDue.current = false;
    (rereadButtonRef.current ?? titleRef.current)?.focus();
  }, [isLocked, file.rereadError]);
  const rereadFileAgain = (columns: StagedColumns) => {
    isFocusDue.current = true;
    void changeColumns(columnChoicesOf(columns));
  };

  // The text of a split comes from the plan of the domain, not from a sum made here.
  const splitTexts = useMemo(() => {
    const say = {
      t,
      currency: file.currency,
      locale,
      nameOf: (ref: AccountRef) =>
        isPendingAccount(ref)
          ? pendingAccountName(ref)
          : (accountNames.get(ref) ?? t("unknownAccount")),
    };
    return new Map(
      [...plan.splits].map(([rowIndex, segments]) => [rowIndex, describeSplit(segments, say)]),
    );
  }, [plan, accountNames, file.currency, locale, t]);
  const hasUnplaced = [...plan.splits.values()].some((segments) =>
    segments.some(({ direction }) => direction === "unplaced"),
  );

  // The buttons of the review leave once the file is imported or cancelled: the focus goes to the title.
  const previousPhase = useRef(phase);
  useEffect(() => {
    const hasChanged = previousPhase.current !== phase;
    previousPhase.current = phase;
    const isSettled = phase === "done" || phase === "cancelled";
    if (hasChanged && isSettled && document.activeElement === document.body) {
      titleRef.current?.focus();
    }
  }, [phase]);

  async function importFile() {
    if (!canImport) return;
    dispatch({ type: "setPhase", file: fileIndex, phase: "importing" });
    try {
      const result = await commitStagedFileAction({
        accountId,
        fileName: file.fileName,
        format: file.format ?? "csv",
        mapping: file.mapping,
        savingsAccountId: defaultSavingsAccountId,
        drafts: rows.map((row) => ({ ...row.draft, details: row.details })),
        overflowChoices: [...overflowChoices],
        replacements: settled.replacements,
      });
      if (result.status === "done" && result.replacedCount > 0) {
        onEntriesReplaced(settled.replacements.map(({ entryId }) => entryId));
      }
      dispatch({
        type: "setPhase",
        file: fileIndex,
        phase: result.status === "done" ? "done" : "reviewing",
        outcome: {
          message: result.message,
          warnings: result.warnings,
          issues: result.issues,
          batchId: result.batchId,
          endDate: result.endDate,
          replacedCount: result.replacedCount,
        },
      });
    } catch (error) {
      console.error("Staged import failed", error);
      dispatch({
        type: "setPhase",
        file: fileIndex,
        phase: "reviewing",
        outcome: {
          message: t("importFailed"),
          warnings: [],
          issues: [],
          batchId: null,
          endDate: null,
          replacedCount: 0,
        },
      });
    }
  }

  const conditions = { isReading, waitFor, entered: settled };
  const canImport = canImportFile(file, conditions);
  const isReviewing = phase === "reviewing" || phase === "importing";
  const blockerText: Record<Exclude<ImportBlocker, "reading">, string> = {
    rereadFailed: t("rereadFailed", { name: file.fileName, message: file.rereadError ?? "" }),
    rowsToFix: t("fixFirst"),
    enteredToChoose: t("entered.chooseFirst", { count: settled.unsettledCount }),
    entryChosenTwice: t("entered.chosenTwice"),
    earlierFile: t("importAfter", { name: waitFor ?? "" }),
  };
  const blockers = phase === "reviewing" ? importBlockers(file, conditions) : [];
  const reasons = blockers.filter((blocker) => blocker !== "reading");
  const isReadingShown = blockers.includes("reading") && readingText !== null;
  const describedBy =
    [
      isReadingShown ? readingId : null,
      reasons.length === 0 ? null : blockersId,
      settled.replacements.length === 0 ? null : undoNoteId,
    ]
      .filter((id) => id !== null)
      .join(" ") || undefined;

  return (
    <section
      aria-labelledby={headingId}
      // A `DataTable` inside then sits straight in this card.
      data-card=""
      className={`@container ${SURFACE_CARD_CLASS} min-[761px]:p-6`}
    >
      <div className={ZONES_CLASS}>
        <div className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
          <span className="grid size-8 place-items-center rounded-full border border-border-glass text-text-muted">
            <Icon icon={FileText} size={18} />
          </span>
          <h2
            id={headingId}
            ref={titleRef}
            tabIndex={-1}
            className="text-title wrap-anywhere outline-none"
          >
            {file.fileName}
          </h2>
          {file.status === "ready" && isReviewing ? (
            <>
              <p className="col-start-2 text-text-muted">
                {t("summary", {
                  rows: rows.length,
                  newCount: rows.length - duplicateCount - problemCount,
                  duplicateCount,
                  problemCount,
                })}
              </p>
              {confirmCount > 0 ? (
                <p className="col-start-2 text-text-muted">
                  {t("toConfirmCount", { count: confirmCount })}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        {file.status === "failed" ? <Notice tone="error">{file.message}</Notice> : null}

        {file.status === "ready" && isReviewing ? (
          <div
            className={`${ZONES_CLASS} [&>*+*]:border-t [&>*+*]:border-divider [&>*+*]:pt-6 [&>details]:-mt-3 [&>details+*]:-mt-3`}
          >
            {columns === null ? null : (
              <ColumnRoles columns={columns} isBusy={isLocked} onChange={changeColumns} />
            )}
            {file.rereadError === null ? null : (
              <div className="flex flex-col items-start gap-4">
                {/* Not an alert: the notice above the import button announces the same sentence. */}
                <p id={rereadErrorId} className={FIELD_ERROR_CLASS}>
                  <FieldErrorContent message={blockerText.rereadFailed} />
                </p>
                {columns === null ? null : (
                  <Button
                    ref={rereadButtonRef}
                    type="button"
                    variant="secondary"
                    disabled={isLocked}
                    aria-describedby={rereadErrorId}
                    onClick={() => rereadFileAgain(columns)}
                  >
                    {t("rereadFile")}
                  </Button>
                )}
              </div>
            )}
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
                <Checkbox
                  checked={onlyToConfirm}
                  onChange={(event) => setOnlyToConfirm(event.currentTarget.checked)}
                  label={t("filterToConfirm", { count: confirmCount })}
                />
                <div
                  role="status"
                  className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-text-muted"
                >
                  <p>{t("selectedCount", { count: selectedShown.length })}</p>
                  <p>{t("showing", { shown: visible.length, total: rows.length })}</p>
                  {bulkMessage === null ? null : <p className="text-text">{bulkMessage}</p>}
                  {file.lastReread === null ? null : (
                    <p>{t("rereadDone", { ...file.lastReread })}</p>
                  )}
                </div>
              </div>
              <BulkEdit
                lookups={lookups}
                selectedCount={selectedShown.length}
                isBusy={isLocked}
                onApply={applyToSelection}
              />
            </div>
            {plan.isChainLooping || hasUnplaced ? (
              <div className="flex flex-col gap-3">
                {plan.isChainLooping ? <Notice>{t("issues.overflowChainCycle")}</Notice> : null}
                {hasUnplaced ? <Notice>{t("unplacedNote")}</Notice> : null}
              </div>
            ) : null}
            <RowsTable
              file={file}
              fileIndex={fileIndex}
              visible={visible}
              selected={selected}
              onSelect={selectRow}
              onSelectAllShown={selectAllShown}
              splitTexts={splitTexts}
              lookups={lookups}
              dispatch={dispatch}
              regionRef={regionRef}
            />
            {assertionLinks === null ? null : (
              <AssertionLinkPanel
                links={assertionLinks}
                fileName={file.fileName}
                currency={file.currency}
                accountNames={accountNames}
              />
            )}
            {enteredMatches.length === 0 ? null : (
              <EnteredPaymentsPanel
                matches={enteredMatches}
                rows={rows}
                currency={file.currency}
                settled={settled}
                isBusy={isLocked}
                onChoose={onChooseEntered}
                undoNoteId={undoNoteId}
              />
            )}
            <div className="flex flex-col gap-4">
              {/* The page announces it once, for every card. */}
              {isReadingShown ? (
                <p id={readingId} className="text-caption text-text-muted">
                  {readingText}
                </p>
              ) : null}
              <div id={blockersId} aria-live="polite" className="flex flex-col gap-3 empty:-mb-4">
                {reasons.map((reason) => (
                  <Notice key={reason}>{blockerText[reason]}</Notice>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  // One primary per screen: the next file to import.
                  variant={waitFor === null ? "primary" : "secondary"}
                  onClick={importFile}
                  blocked={!canImport}
                  pending={phase === "importing"}
                  aria-describedby={describedBy}
                  className={WRAPPING_LABEL_CLASS}
                >
                  {t("importFile")}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    dispatch({ type: "setPhase", file: fileIndex, phase: "cancelled" })
                  }
                  disabled={phase === "importing" || isReading}
                  className={WRAPPING_LABEL_CLASS}
                >
                  {t("cancelFile")}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <div role="status" className="flex flex-col gap-3 empty:-mt-6">
          {phase === "cancelled" ? <p>{t("cancelled")}</p> : null}
          {outcome === null || isUndone ? null : (
            <>
              <p className="flex items-start gap-3 font-medium">
                {phase === "done" ? (
                  <span className="mt-px shrink-0">
                    <Icon icon={CheckCircle} />
                  </span>
                ) : null}
                {outcome.message}
              </p>
              {outcome.issues.length > 0 ? (
                <ul className="list-disc pl-6">
                  {outcome.issues.map((issue, position) => (
                    <li key={position}>
                      <TextWithAmounts text={issue.message} currency={file.currency} />
                    </li>
                  ))}
                </ul>
              ) : null}
              {outcome.warnings.length > 0 ? (
                <ul className="flex flex-col gap-3">
                  {outcome.warnings.map((warning) => (
                    <li key={warning}>
                      <Notice>
                        <TextWithAmounts text={warning} currency={file.currency} />
                      </Notice>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
          {phase === "done" && !isUndone ? (
            <Link href="/categories" className={`${buttonClass("link")} self-start`}>
              {t("toCategorize")}
            </Link>
          ) : null}
        </div>

        {phase === "done" && outcome?.batchId != null && outcome.endDate !== null ? (
          <div className={`${ZONES_CLASS} *:border-t *:border-divider *:pt-6`}>
            {isUndone ? null : (
              <>
                <BalanceCheckPanel
                  batchId={outcome.batchId}
                  endDate={outcome.endDate}
                  currency={file.currency}
                />
                <PlannedMatchesPanel batchId={outcome.batchId} currency={file.currency} />
                <RuleProposalsPanel batchId={outcome.batchId} />
              </>
            )}
            <UndoImportPanel
              batchId={outcome.batchId}
              fileName={file.fileName}
              replacedCount={outcome.replacedCount}
              onUndone={() => setIsUndone(true)}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
