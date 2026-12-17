import { getTranslations } from "next-intl/server";

import { Amount } from "../../components/amount";
import { CategoryDot } from "../../components/category-dot";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { formatDisplayAmount } from "../../domain/money";
import { monthOf } from "../../domain/synthesis";
import { capitalizeFirst, formatMonthName } from "../../i18n/dates";
import { readMonthOverview } from "../month-figures-data";
import home from "./home.module.css";
import { readRequestDay } from "./request-day";
import { UnconvertedNote } from "./unconverted-note";
import { VARIANT_STYLES, type HomeVariant } from "./variant";
import { isLongAmount } from "./view";

/** "December, to the 10th": the words of the h2, which each page sets in its own heading. */
export async function MonthTitle() {
  const { locale, today } = await readRequestDay();
  const t = await getTranslations("home");
  return t("monthTitle", {
    month: capitalizeFirst(formatMonthName(monthOf(today), locale), locale),
    day: Number(today.slice(8, 10)),
  });
}

export async function MonthFigures({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { locale, today } = await readRequestDay();
  const [t, overview] = await Promise.all([getTranslations("home"), readMonthOverview(today)]);
  const { figures, referenceCurrency } = overview;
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
      <dl className={isLong ? `${styles.monthGrid} ${styles.monthGridLong}` : styles.monthGrid}>
        {stats.map((stat) => (
          <div key={stat.key} className={styles.stat}>
            <dt className={home.statLabel}>{stat.label}</dt>
            <dd className={styles.statValue}>
              <Amount>{stat.text}</Amount>
            </dd>
          </div>
        ))}
      </dl>
      {overview.largestOutflow !== null ? (
        <p className={styles.biggest}>
          {/* Overview shows the same category with its dot in the legend next to it. */}
          {variant === "home" ? (
            <CategoryDot colorKey={overview.largestOutflow.colorKey} className={home.biggestDot} />
          ) : null}
          {t.rich("largestOutflow", {
            category: overview.largestOutflow.name,
            share: overview.largestOutflow.share,
            name: (chunks) => <strong className={home.biggestName}>{chunks}</strong>,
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

export function MonthFiguresSkeleton({ variant, label }: { variant: HomeVariant; label: string }) {
  const styles = VARIANT_STYLES[variant];
  return (
    <SkeletonRegion label={label}>
      {variant === "home" ? (
        <SkeletonLine size="heading" width="1/2" className={home.sectionTitle} />
      ) : null}
      <div className={styles.monthGrid}>
        {SKELETON_STATS.map((index) => (
          <div key={index} className={styles.stat}>
            <SkeletonLine size="caption" width="1/3" className={home.statLabel} />
            <SkeletonBlock className={`rounded-control ${styles.statValueSkeleton}`} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
