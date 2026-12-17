import { getTranslations } from "next-intl/server";

import { MonthEndChart, type MonthEndChartText } from "../../charts/month-end-chart";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { lastCompleteMonth } from "../../domain/synthesis";
import { formatMonthName, formatShortMonthName } from "../../i18n/dates";
import { monthEndSeries } from "../month-end-series";
import { readChartMonths } from "../real-chart-data";
import { readRequestDay } from "./request-day";
import { VARIANT_STYLES, type HomeVariant } from "./variant";

export async function HomeChart({ variant, titleId }: { variant: HomeVariant; titleId: string }) {
  const { locale, today } = await readRequestDay();
  const [t, chartMonths] = await Promise.all([
    getTranslations("monthEndChart"),
    readChartMonths(today),
  ]);
  const data = monthEndSeries(chartMonths, {
    locale,
    labels: { checking: t("checking"), savings: t("savings") },
    formatTick: formatShortMonthName,
  });
  const text: MonthEndChartText = {
    title: t("title"),
    hint: t("hint", { month: formatMonthName(lastCompleteMonth(today), locale) }),
    horizon: t("horizon"),
    horizonOptions: {
      3: t("months", { count: 3 }),
      6: t("months", { count: 6 }),
      12: t("months", { count: 12 }),
    },
    today: t("today"),
    real: t("real"),
    planned: t("planned"),
    label: t("label"),
    tableToggle: t("tableToggle"),
    month: t("month"),
    kind: t("kind"),
    empty: t("empty"),
    unconverted: t("unconverted", { currencies: data.unconverted.join(", ") }),
  };

  return <MonthEndChart variant={variant} titleId={titleId} data={data} text={text} />;
}

export function HomeChartSkeleton({
  variant,
  title,
  titleId,
  label,
}: {
  variant: HomeVariant;
  title: string;
  titleId: string;
  label: string;
}) {
  const styles = VARIANT_STYLES[variant];

  return (
    <SkeletonRegion label={label} className="skeleton-card">
      <h2 id={titleId} className={variant === "home" ? "section-title" : "text-title font-regular"}>
        {title}
      </h2>
      <SkeletonLine width="1/2" className={styles.chartHintSkeleton} />
      <SkeletonBlock className={`rounded-control ${styles.chartPlotSkeleton}`} />
    </SkeletonRegion>
  );
}
