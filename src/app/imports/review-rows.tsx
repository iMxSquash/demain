"use client";

import { Check, PencilSimple } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { memo, useCallback, useEffect, useId, useRef, useState } from "react";

import { Amount } from "../../components/amount";
import { Button } from "../../components/button";
import { Icon } from "../../components/icon";
import { IconButton, IconButtonSlot } from "../../components/icon-button";
import { TwoLines } from "../../components/two-lines";
import { isCalendarDate } from "../../domain/account";
import { readImportDraft } from "../../domain/import-draft";
import { formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import type { ReviewFile, ReviewRow } from "./review-state";
import { RowEditor, RowNotes, type ReviewDispatch, type RowLookups } from "./staged-row-editor";

/** The part of the list a row being edited stays in, although what it needed is settled. */
type Part = "toCheck" | "others";

function partOf(row: ReviewRow): Part {
  return row.problem !== null || (row.needsConfirmation && !row.isDuplicate) ? "toCheck" : "others";
}

/** Whether a file has a row the user should look at. */
export function hasRowToCheck({ rows }: Pick<ReviewFile, "rows">): boolean {
  return rows.some((row) => partOf(row) === "toCheck");
}

/**
 * One row as text: its label, then its date and how it is classified, then its amount. Memoized:
 * typing in one row does not draw the hundreds of others again.
 */
const RowText = memo(function RowText({
  row,
  currency,
  lookups,
  splitText,
}: {
  row: ReviewRow;
  currency: string;
  lookups: RowLookups;
  splitText: string | null;
}) {
  const t = useTranslations("imports.staged");
  const modes = useTranslations("transactions.paymentModes");
  const locale = useLocale();
  const { date, label } = row.draft;
  const { type, categoryId, paymentMode, savingsAccountId } = row.details;
  const reading = readImportDraft(row.draft, currency);
  const savingsName =
    savingsAccountId === null
      ? lookups.defaultSavingsName
      : lookups.savingsAccounts.find(({ id }) => id === savingsAccountId)?.name;
  const classified =
    row.linkedTo !== null
      ? t("transfers.linkedTo", { account: row.linkedTo })
      : type === "savings"
        ? savingsName && t("groups.savings", { name: savingsName })
        : lookups.categories.find(({ id }) => id === categoryId)?.name;
  const facts = [
    isCalendarDate(date) ? formatCalendarDate(date, locale) : date,
    paymentMode === null ? null : modes(paymentMode),
    row.isDuplicate ? t("stateDuplicate") : (classified ?? t("noCategory")),
  ].filter(Boolean);

  return (
    <>
      <TwoLines
        title={label}
        facts={facts.join(", ")}
        className={row.isDuplicate ? "text-text-muted" : ""}
      >
        <RowNotes row={row} currency={currency} splitText={splitText} />
      </TwoLines>
      <span className={`text-right whitespace-nowrap ${row.isDuplicate ? "text-text-muted" : ""}`}>
        <Amount>
          {reading.ok
            ? formatDisplayAmount(reading.row.amount, currency, locale, "exceptZero")
            : row.draft.amount}
        </Amount>
      </span>
    </>
  );
});

interface ReviewRowsProps {
  file: ReviewFile;
  fileIndex: number;
  splitTexts: ReadonlyMap<number, string>;
  lookups: RowLookups;
  isEditable: boolean;
  dispatch: ReviewDispatch;
}

/** The rows of a file as text, those to check first; each one opens its editor in place. */
export function ReviewRows({
  file,
  fileIndex,
  splitTexts,
  lookups,
  isEditable,
  dispatch,
}: ReviewRowsProps) {
  const t = useTranslations("imports.staged");
  const headingId = useId();
  const [editing, setEditing] = useState<ReadonlyMap<number, Part>>(new Map());
  const [focusedLine, setFocusedLine] = useState<number | null>(null);
  const focusTargets = useRef(new Map<number, HTMLElement>());
  const closedLine = useRef<number | null>(null);

  // A row to fix is open from the start, and stays open once it reads well: the user is typing in it.
  const toOpen = file.rows.filter(({ problem, line }) => problem !== null && !editing.has(line));
  if (toOpen.length > 0) {
    setEditing(new Map([...editing, ...toOpen.map(({ line }) => [line, "toCheck"] as const)]));
  }

  // Closing the editor removes the button that had the focus: it goes back to the row.
  useEffect(() => {
    if (closedLine.current === null) return;
    focusTargets.current.get(closedLine.current)?.focus();
    closedLine.current = null;
  }, [editing]);

  const close = useCallback((line: number) => {
    closedLine.current = line;
    setEditing((previous) => new Map([...previous].filter(([other]) => other !== line)));
  }, []);

  const focusTarget = (line: number) => (node: HTMLElement | null) => {
    if (node === null) focusTargets.current.delete(line);
    else focusTargets.current.set(line, node);
  };

  const places = file.rows.map((row, index) => ({ row, index }));
  // A linked row has nothing to edit: its editor comes back when the user unlinks it. An amount
  // being typed may match a movement on the way: that editor stays until the focus leaves it.
  const isEditing = ({ line, linkedTo }: ReviewRow) =>
    editing.has(line) && (linkedTo === null || line === focusedLine);
  const inPart = (part: Part) =>
    places.filter(
      ({ row }) => ((isEditing(row) ? editing.get(row.line) : undefined) ?? partOf(row)) === part,
    );

  const list = (part: Part, labelledBy?: string) => (
    <ul
      aria-labelledby={labelledBy}
      aria-label={labelledBy === undefined ? t("tableCaption", { name: file.fileName }) : undefined}
    >
      {inPart(part).map(({ row, index }) => {
        const splitText = splitTexts.get(index) ?? null;
        return (
          <li key={row.line} className="border-divider not-first:border-t">
            {isEditable && isEditing(row) ? (
              <div
                className="flex flex-col items-start gap-4 py-4 *:w-full"
                onFocus={() => setFocusedLine(row.line)}
                onBlur={({ currentTarget, relatedTarget }) => {
                  if (!currentTarget.contains(relatedTarget)) setFocusedLine(null);
                }}
              >
                <RowEditor
                  row={row}
                  fileIndex={fileIndex}
                  rowIndex={index}
                  currency={file.currency}
                  splitText={splitText}
                  lookups={lookups}
                  dispatch={dispatch}
                />
                {row.problem === null ? (
                  <div>
                    <Button type="button" variant="secondary" onClick={() => close(row.line)}>
                      <Icon icon={Check} />
                      {t("rowDone")}
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div
                // Without its pencil, a linked row takes the focus itself when its editor closes.
                ref={row.linkedTo === null ? undefined : focusTarget(row.line)}
                tabIndex={row.linkedTo === null ? undefined : -1}
                className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-3 py-2.5"
              >
                <RowText
                  row={row}
                  currency={file.currency}
                  lookups={lookups}
                  splitText={splitText}
                />
                {isEditable && !row.isDuplicate && row.linkedTo === null ? (
                  <IconButton
                    ref={focusTarget(row.line)}
                    type="button"
                    icon={PencilSimple}
                    label={t("editRow", { line: row.line, label: row.draft.label })}
                    tip={t("edit")}
                    onClick={() => setEditing(new Map(editing).set(row.line, part))}
                  />
                ) : (
                  <IconButtonSlot />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );

  if (inPart("toCheck").length === 0) return list("others");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h3 id={`${headingId}-check`} className="text-title">
          {t("toCheckHeading")}
        </h3>
        {list("toCheck", `${headingId}-check`)}
      </div>
      {inPart("others").length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <h3 id={`${headingId}-others`} className="text-title">
            {t("othersHeading")}
          </h3>
          {list("others", `${headingId}-others`)}
        </div>
      )}
    </div>
  );
}
