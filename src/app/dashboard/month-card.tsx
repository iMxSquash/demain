import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { Amount } from "../../components/amount";
import { CATEGORY_FILL_CLASS } from "../../components/category-colors";
import { CategoryDot, HollowDot } from "../../components/category-dot";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import type { OutflowRow } from "../../domain/month-figures";
import { formatMonthName } from "../../i18n/dates";
import { EmptyBlock } from "../home/empty-block";
import { MonthFigures, MonthFiguresSkeleton, MonthTitle } from "../home/month-figures";
import { readRequestDay } from "../home/request-day";
import { readMonthOverview } from "../month-figures-data";
import { AddTransactionLink } from "../transactions/add-transaction-link";
import { CardHeading } from "./card-heading";
import styles from "./dashboard.module.css";
import { barSegments } from "./view";

const rowKey = (row: OutflowRow) => (row.kind === "category" ? row.categoryId : row.kind);

function OutflowBar({ rows, label }: { rows: readonly OutflowRow[]; label: string }) {
  const segments = barSegments(rows);

  return (
    <svg role="img" aria-label={label} className={styles.bar}>
      {segments.map(({ x, width, colorKey }, index) => (
        <rect
          key={index}
          x={x}
          width={width}
          height="100%"
          className={CATEGORY_FILL_CLASS[colorKey]}
        />
      ))}
      {/* The 2 px gaps: a percentage width cannot leave them out without a style attribute. */}
      {segments.slice(1).map(({ x }, index) => (
        <line key={index} x1={x} x2={x} y1="0" y2="100%" className={styles.barGap} />
      ))}
    </svg>
  );
}

async function Outflows() {
  const { locale, today } = await readRequestDay();
  const [t, overview] = await Promise.all([getTranslations("dashboard"), readMonthOverview(today)]);
  const rows = overview.outflowsByCategory;

  if (rows.length === 0) {
    // Without any transaction, the card of the recent ones already asks for the first.
    const hasTransactions = overview.recentTransactions.length > 0;
    return (
      <EmptyBlock action={hasTransactions ? <AddTransactionLink /> : null}>
        {t("outflowsEmpty")}
      </EmptyBlock>
    );
  }

  return (
    <>
      <OutflowBar
        rows={rows}
        label={t("outflowsLabel", { month: formatMonthName(overview.month, locale) })}
      />
      <ul>
        {rows.map((row) => (
          <li key={rowKey(row)} className={styles.legendRow}>
            {row.kind === "uncategorized" ? (
              <HollowDot />
            ) : (
              <CategoryDot colorKey={row.kind === "category" ? row.colorKey : "neutral"} />
            )}
            <span className={styles.legendName}>
              {row.kind === "category"
                ? row.name
                : t(row.kind === "uncategorized" ? "toCategorize" : "other")}
            </span>
            <span className={styles.legendAmount}>
              <Amount>{formatDisplayAmount(row.amount, overview.referenceCurrency, locale)}</Amount>
            </span>
            <span className={styles.legendShare}>{t("share", { percent: row.share })}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const SKELETON_ROWS = [0, 1, 2, 3, 4];

function OutflowsSkeleton({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label}>
      <SkeletonBlock className={`rounded-pill ${styles.bar}`} />
      {SKELETON_ROWS.map((row) => (
        <div key={row} className={styles.legendRow}>
          <span aria-hidden="true" />
          <SkeletonLine width="1/2" />
          <SkeletonLine className={styles.legendAmountSkeleton} />
          <SkeletonLine size="caption" />
        </div>
      ))}
    </SkeletonRegion>
  );
}

export async function MonthCard() {
  const [t, tLoading] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("loading"),
  ]);

  return (
    <section className={`${styles.card} ${styles.monthCard}`} aria-labelledby="month-title">
      {/* The heading waits for its month: an h2 around a skeleton would have no name. */}
      <Suspense
        fallback={
          <SkeletonRegion label={tLoading("figures")} className={styles.cardHeading}>
            <SkeletonLine size="title" className={styles.monthTitleSkeleton} />
          </SkeletonRegion>
        }
      >
        <CardHeading titleId="month-title" link={{ href: "/synthesis", label: t("seeSynthesis") }}>
          <MonthTitle />
        </CardHeading>
      </Suspense>
      <div className={styles.monthHalves}>
        <div className={styles.monthHalf}>
          <Suspense
            fallback={<MonthFiguresSkeleton variant="overview" label={tLoading("figures")} />}
          >
            <MonthFigures variant="overview" />
          </Suspense>
        </div>
        <div className={styles.monthHalf}>
          <h3 className={styles.outflowsTitle}>{t("outflows")}</h3>
          <Suspense fallback={<OutflowsSkeleton label={tLoading("list")} />}>
            <Outflows />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
