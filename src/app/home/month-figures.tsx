import { getTranslations } from "next-intl/server";

import { Amount } from "../../components/amount";
import { CategoryDot } from "../../components/category-dot";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import { capitalizeFirst, formatMonthName } from "../../i18n/dates";
import { readMonthOverview } from "../month-figures-data";
import styles from "./home.module.css";
import { readRequestDay } from "./request-day";
import { UnconvertedNote } from "./unconverted-note";
import { isLongAmount } from "./view";

export async function MonthFigures({ titleId }: { titleId: string }) {
  const { locale, today } = await readRequestDay();
  const [t, overview] = await Promise.all([getTranslations("home"), readMonthOverview(today)]);
  const { figures, referenceCurrency } = overview;
  const month = capitalizeFirst(formatMonthName(overview.month, locale), locale);
  const day = Number(today.slice(8, 10));
  const stats = [
    { key: "in", label: t("in"), amount: figures.in },
    { key: "out", label: t("out"), amount: figures.out },
    { key: "net", label: t("net"), amount: figures.net },
    { key: "saved", label: t("saved"), amount: figures.saved },
  ].map((stat) => ({
    ...stat,
    text: formatDisplayAmount(stat.amount, referenceCurrency, locale, "exceptZero"),
  }));
  // One size for the four figures: the longest decides.
  const isLong = stats.some((stat) => isLongAmount(stat.text));

  return (
    <>
      <h2 id={titleId} className={`section-title ${styles.sectionTitle}`}>
        {t("monthTitle", { month, day })}
      </h2>
      <dl className={isLong ? `${styles.monthGrid} ${styles.monthGridLong}` : styles.monthGrid}>
        {stats.map((stat) => (
          <div key={stat.key} className={styles.stat}>
            <dt className={styles.statLabel}>{stat.label}</dt>
            <dd className={styles.statValue}>
              <Amount>{stat.text}</Amount>
            </dd>
          </div>
        ))}
      </dl>
      {overview.largestOutflow !== null ? (
        <p className={styles.biggest}>
          <CategoryDot colorKey={overview.largestOutflow.colorKey} className={styles.biggestDot} />
          {t.rich("largestOutflow", {
            category: overview.largestOutflow.name,
            share: overview.largestOutflow.share,
            name: (chunks) => <strong className={styles.biggestName}>{chunks}</strong>,
          })}
        </p>
      ) : null}
      <UnconvertedNote
        currencies={figures.unconvertedCurrencies}
        message={(currencies) => t("monthUnconverted", { currencies })}
      />
    </>
  );
}

const SKELETON_STATS = [0, 1, 2, 3];

export function MonthFiguresSkeleton({ label }: { label: string }) {
  return (
    <SkeletonRegion label={label}>
      <SkeletonLine size="heading" width="1/2" className={styles.sectionTitle} />
      <div className={styles.monthGrid}>
        {SKELETON_STATS.map((index) => (
          <div key={index} className={styles.stat}>
            <SkeletonLine size="caption" width="1/3" className={styles.statLabel} />
            <SkeletonBlock className={`rounded-control ${styles.statValueSkeleton}`} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
