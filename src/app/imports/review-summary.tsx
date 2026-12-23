"use client";

import { CheckCircle } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { useId, type ReactNode, type Ref } from "react";

import { Amount, TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Icon } from "../../components/icon";
import { Notice } from "../../components/notice";
import { PageSection } from "../../components/page-section";
import { formatAmount, formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import { reviewTotals, uncoveredSpans, type ReviewFile } from "./review-state";

interface ReviewSummaryProps {
  /** Every file of the review: those that could not be read say why here. */
  files: readonly ReviewFile[];
  currency: string;
  /** The account that receives the files, and the savings account when a row needs one. */
  children: ReactNode;
  /** What holds the import, one sentence each. */
  blockers: readonly string[];
  /** Movements a category could still be given to. */
  undecidedCount: number;
  isBusy: boolean;
  isImporting: boolean;
  onImport: () => void;
  onLeave: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}

/** What is about to be imported, in figures, and the one button that does it. */
export function ReviewSummary({
  files,
  currency,
  children,
  blockers,
  undecidedCount,
  isBusy,
  isImporting,
  onImport,
  onLeave,
  headingRef,
}: ReviewSummaryProps) {
  const t = useTranslations("imports.staged");
  const locale = useLocale();
  const headingId = useId();
  const blockersId = useId();
  const noteId = useId();

  const reviewed = files.filter(({ phase }) => phase === "reviewing" || phase === "importing");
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
  const isBlocked = blockers.length > 0 || isBusy;

  return (
    <PageSection
      id={headingId}
      heading={
        reviewed.length === 0
          ? t("summary.nothing")
          : totals.count === 0
            ? t("summary.allKnown")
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
      {isComplete ? (
        <p className="flex items-start gap-3">
          <span className="mt-px shrink-0">
            <Icon icon={CheckCircle} />
          </span>
          {t("summary.complete")}
        </p>
      ) : null}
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
          <Button type="button" variant="secondary" disabled={isImporting} onClick={onLeave}>
            {totals.count === 0 ? t("backToImport") : t("cancel")}
          </Button>
        </div>
        <p id={noteId} className="text-caption text-text-muted empty:hidden">
          {totals.count === 0
            ? null
            : undecidedCount > 0
              ? t("summary.noteUndecided", { count: undecidedCount })
              : t("summary.note")}
        </p>
      </div>
    </PageSection>
  );
}
