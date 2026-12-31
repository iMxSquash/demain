"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, type ReactNode, type Ref } from "react";

import { Amount, TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { CheckLine } from "../../components/check-line";
import { Notice } from "../../components/notice";
import { PageSection } from "../../components/page-section";
import { isFileToImport } from "../../domain/import-review";
import { formatAmount, formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import type { NextAccount } from "./review-session";
import { reviewTotals, uncoveredSpans, type ReviewFile } from "./review-state";

interface ReviewSummaryProps {
  /** Every file of the review: those that could not be read say why here. */
  files: readonly ReviewFile[];
  currency: string;
  /** The account that receives the files, and the savings account when a row needs one. */
  children: ReactNode;
  /** Savings accounts of the rows that have their own statements. */
  accountsCountedTwice: readonly { id: number; name: string }[];
  /** What holds the import, one sentence each. */
  blockers: readonly string[];
  /** Movements a category could still be given to. */
  undecidedCount: number;
  isBusy: boolean;
  isImporting: boolean;
  onImport: () => void;
  /** The account to review after this one; null at the last one. */
  next: NextAccount | null;
  onLeave: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

/** What is about to be imported, in figures, and the one button that does it. */
export function ReviewSummary({
  files,
  currency,
  children,
  accountsCountedTwice,
  blockers,
  undecidedCount,
  isBusy,
  isImporting,
  onImport,
  next,
  onLeave,
  headingRef,
}: ReviewSummaryProps) {
  const t = useTranslations("imports.staged");
  const locale = useLocale();
  const headingId = useId();
  const blockersId = useId();
  const noteId = useId();
  const cancelNoteId = useId();

  const reviewed = files.filter(isFileToImport);
  const failed = files.filter(({ phase }) => phase === "failed");
  const refused = reviewed.filter(({ outcome }) => outcome !== null);
  const totals = reviewTotals(reviewed);
  const gaps = reviewed.flatMap(({ fileName, statementGap }) =>
    statementGap === null || statementGap === 0 ? [] : [{ fileName, gap: statementGap }],
  );
  const isComplete = reviewed.length > 0 && reviewed.every((file) => file.statementGap === 0);
  const money = (amount: number) => formatDisplayAmount(amount, currency, locale, "exceptZero");
  const figures = [
    { label: t("summary.incoming"), value: <Amount>{money(totals.incoming)}</Amount> },
    { label: t("summary.outgoing"), value: <Amount>{money(totals.outgoing)}</Amount> },
  ];
  const isRowToFix = reviewed.some(({ rows }) => rows.some(({ problem }) => problem !== null));
  const isBlocked = blockers.length > 0 || isBusy;

  return (
    <PageSection
      id={headingId}
      heading={
        reviewed.length === 0
          ? t("summary.nothing")
          : totals.count === 0
            ? t(isRowToFix ? "summary.toFix" : "summary.allKnown")
            : t("summary.heading", { count: totals.count })
      }
      headingRef={headingRef}
      card
    >
      {totals.count === 0 ? null : (
        <div className="@container">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 @min-[640px]:grid-cols-[auto_auto_1fr] @min-[640px]:gap-x-12">
            {figures.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-caption text-text-muted">{label}</dt>
                <dd className="text-title whitespace-nowrap">{value}</dd>
              </div>
            ))}
            <div className="@max-[640px]:col-span-2">
              <dt className="text-caption text-text-muted">{t("summary.period")}</dt>
              <dd className="text-title">
                {t("file.period", {
                  from: formatCalendarDate(totals.firstDate ?? "", locale),
                  to: formatCalendarDate(totals.lastDate ?? "", locale),
                })}
              </dd>
            </div>
          </dl>
        </div>
      )}
      {isComplete ? <CheckLine>{t("summary.complete")}</CheckLine> : null}
      {totals.duplicates === 0 ? null : (
        <p className="text-text-muted">{t("summary.duplicates", { count: totals.duplicates })}</p>
      )}
      {failed.map(({ fileName, message, sourceIndex }) => (
        <Notice key={sourceIndex} tone="error">
          <span className="wrap-anywhere">{t("summary.failed", { name: fileName, message })}</span>
        </Notice>
      ))}
      {gaps.map(({ fileName, gap }) => (
        <Notice key={fileName}>
          <TextWithAmounts
            text={t("summary.gap", {
              name: fileName,
              amount: formatAmount(Math.abs(gap), currency, locale),
            })}
            currency={currency}
          />
        </Notice>
      ))}
      {uncoveredSpans(reviewed).map(({ after, before }) => (
        <Notice key={after}>
          {t("summary.uncovered", {
            after: formatCalendarDate(after, locale),
            before: formatCalendarDate(before, locale),
          })}
        </Notice>
      ))}
      {reviewed.length === 0 ? null : children}
      <div aria-live="polite" className="flex flex-col gap-3 empty:-mb-5">
        {accountsCountedTwice.map(({ id, name }) => (
          <Notice key={id}>{t("savingsHasStatements", { account: name })}</Notice>
        ))}
      </div>
      {refused.map(({ fileName, outcome, sourceIndex }) => (
        <div key={sourceIndex} className="flex flex-col gap-3">
          <Notice tone="error">
            {t("summary.failed", { name: fileName, message: outcome?.message ?? "" })}
          </Notice>
          {outcome === null || outcome.issues.length === 0 ? null : (
            <ul className="list-disc pl-6">
              {outcome.issues.map((issue, position) => (
                <li key={position}>
                  <TextWithAmounts text={issue.message} currency={currency} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      <div id={blockersId} aria-live="polite" className="flex flex-col gap-3 empty:-mb-5">
        {blockers.map((blocker) => (
          <Notice key={blocker}>{blocker}</Notice>
        ))}
      </div>
      <div className="@container flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          {reviewed.length === 0 || totals.count === 0 ? null : (
            <Button
              type="button"
              onClick={onImport}
              blocked={isBlocked}
              pending={isImporting}
              pendingLabel={t("importing")}
              aria-describedby={`${blockersId} ${noteId}`}
              className={WRAPPING_LABEL_CLASS}
            >
              {t("importAll", { count: totals.count })}
            </Button>
          )}
          {next === null ? null : (
            <Button
              type="button"
              variant={totals.count === 0 && !isRowToFix ? "primary" : "secondary"}
              disabled={isImporting}
              pending={isBusy}
              onClick={next.onOpen}
              className={WRAPPING_LABEL_CLASS}
            >
              {t("queue.skipTo", { account: next.name })}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={isImporting}
            onClick={onLeave}
            aria-describedby={next === null ? undefined : cancelNoteId}
          >
            {totals.count === 0 && next === null ? t("backToImport") : t("cancel")}
          </Button>
        </div>
        <p id={noteId} className="text-caption text-text-muted empty:hidden">
          {totals.count === 0
            ? null
            : undecidedCount > 0
              ? t("summary.noteUndecided", { count: undecidedCount })
              : t("summary.note")}
        </p>
        {next === null ? null : (
          <p id={cancelNoteId} className="text-caption text-text-muted">
            {t("queue.cancelNote")}
          </p>
        )}
      </div>
    </PageSection>
  );
}
