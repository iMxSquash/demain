"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Pill } from "../../components/data-display";
import { Disclosure } from "../../components/disclosure";
import { Notice } from "../../components/notice";
import { TwoLines } from "../../components/two-lines";
import type { AssertionLinks } from "../../domain/import-assertions";
import { isPendingAccount, pendingAccountName } from "../../domain/import-overflow";
import type { FilePlan } from "../../domain/import-review";
import type { AccountRef } from "../../domain/overflow";
import { formatCalendarDate } from "../../i18n/dates";
import { AssertionLinkPanel } from "./assertion-link-panel";
import { ColumnRoles } from "./column-roles";
import type { ColumnChoiceFields } from "./import-form-data";
import { columnChoicesOf } from "./reread-file";
import { hasRowToCheck, ReviewRows } from "./review-rows";
import { reviewTotals, type ReviewFile } from "./review-state";
import { describeSplit } from "./review-text";
import type { ReviewDispatch, RowLookups } from "./staged-row-editor";
import { UndoImportButton } from "./undo-import-button";

interface FileDetailsProps {
  file: ReviewFile;
  fileIndex: number;
  plan: FilePlan;
  /** What the balance assertions of the period say about the file; null when it is not compared. */
  assertionLinks: AssertionLinks | null;
  accountNames: ReadonlyMap<number, string>;
  lookups: RowLookups;
  isBusy: boolean;
  /** What is sent was fixed when the button was pressed: the rows wait for the end. */
  isImporting: boolean;
  /** The other files can be imported without this one. */
  canBeLeftOut: boolean;
  /** Reads the file again with other columns. */
  onChangeColumns: (choices: ColumnChoiceFields) => Promise<unknown>;
  onUndone: (message: string) => void;
  dispatch: ReviewDispatch;
}

/** One file of the review, closed: its name, what it holds and where it stands. */
export function FileDetails({
  file,
  fileIndex,
  plan,
  assertionLinks,
  accountNames,
  lookups,
  isBusy,
  isImporting,
  canBeLeftOut,
  onChangeColumns,
  onUndone,
  dispatch,
}: FileDetailsProps) {
  const t = useTranslations("imports.staged");
  const locale = useLocale();
  const { phase, outcome, columns, statementGap } = file;
  const isReviewing = phase === "reviewing" || phase === "importing";
  const needsLook = phase === "reviewing" && (hasRowToCheck(file) || file.rereadError !== null);
  // Opened when something is to check, never closed under the user once it is settled.
  const [isOpened, setIsOpened] = useState(needsLook);
  if (needsLook && !isOpened) setIsOpened(true);

  // The button is disabled while the file is read, which drops the focus: it is given back.
  const rereadButtonRef = useRef<HTMLButtonElement>(null);
  const isFocusDue = useRef(false);
  useEffect(() => {
    if (isBusy || !isFocusDue.current) return;
    isFocusDue.current = false;
    rereadButtonRef.current?.focus();
  }, [isBusy]);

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

  const { count, duplicates, firstDate, lastDate } = useMemo(() => reviewTotals([file]), [file]);
  const facts = [
    phase === "done" && outcome !== null
      ? t("file.imported", { count: outcome.importedCount })
      : t("file.count", { count }),
    firstDate === null || lastDate === null
      ? null
      : t("file.period", {
          from: formatCalendarDate(firstDate, locale),
          to: formatCalendarDate(lastDate, locale),
        }),
    phase !== "done" && duplicates > 0 ? t("file.duplicates", { count: duplicates }) : null,
    isReviewing && statementGap === 0 ? t("file.complete") : null,
  ].filter(Boolean);
  const state =
    phase === "cancelled" ? (
      <Pill tone="muted">{t(outcome === null ? "file.leftOut" : "file.undone")}</Pill>
    ) : phase === "done" ? (
      <Pill>{t(outcome?.batchId == null ? "file.nothingNew" : "file.done")}</Pill>
    ) : needsLook ? (
      <Pill tone="warning">{t("file.toCheck")}</Pill>
    ) : null;

  return (
    <Disclosure
      open={isOpened}
      edges="none"
      summary={
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
          <TwoLines title={file.fileName} facts={facts.join(", ")} />
          {state}
        </span>
      }
    >
      <div className="flex flex-col gap-6 pb-6">
        <p role="status" className="empty:hidden">
          {phase === "cancelled" ? outcome?.message : null}
        </p>
        {file.rereadError === null ? null : (
          <div className="flex flex-col items-start gap-4">
            <Notice tone="error">
              {t("rereadFailed", { name: file.fileName, message: file.rereadError })}
            </Notice>
            {columns === null ? null : (
              <Button
                ref={rereadButtonRef}
                type="button"
                variant="secondary"
                disabled={isBusy}
                onClick={() => {
                  isFocusDue.current = true;
                  void onChangeColumns(columnChoicesOf(columns));
                }}
              >
                {t("rereadFile")}
              </Button>
            )}
          </div>
        )}
        {isReviewing && plan.isChainLooping ? (
          <Notice>{t("issues.overflowChainCycle")}</Notice>
        ) : null}
        {isReviewing && hasUnplaced ? <Notice>{t("unplacedNote")}</Notice> : null}
        <ReviewRows
          file={file}
          fileIndex={fileIndex}
          splitTexts={splitTexts}
          lookups={lookups}
          isEditable={phase === "reviewing" && !isImporting}
          dispatch={dispatch}
        />
        {!isReviewing || assertionLinks === null || assertionLinks.checked === 0 ? null : (
          <AssertionLinkPanel
            links={assertionLinks}
            fileName={file.fileName}
            currency={file.currency}
            accountNames={accountNames}
          />
        )}
        {isReviewing && columns !== null ? (
          <div>
            <ColumnRoles columns={columns} isBusy={isBusy} onChange={onChangeColumns} />
            <p role="status" className="text-caption text-text-muted">
              {file.lastReread === null ? null : t("rereadDone", { ...file.lastReread })}
            </p>
          </div>
        ) : null}
        {canBeLeftOut && (isReviewing || (phase === "cancelled" && outcome === null)) ? (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            className={`self-start ${WRAPPING_LABEL_CLASS}`}
            onClick={() =>
              dispatch({
                type: "setPhase",
                file: fileIndex,
                phase: isReviewing ? "cancelled" : "reviewing",
              })
            }
          >
            {t(isReviewing ? "leaveOut" : "takeBack")}
          </Button>
        ) : null}
        {phase === "done" && outcome?.batchId != null ? (
          <UndoImportButton
            batchId={outcome.batchId}
            fileName={file.fileName}
            replacedNote={
              outcome.replacedCount > 0
                ? t("undo.replacedNote", { count: outcome.replacedCount })
                : undefined
            }
            onUndone={onUndone}
          />
        ) : null}
      </div>
    </Disclosure>
  );
}
