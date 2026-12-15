import { getTranslations } from "next-intl/server";

import { MonthEndChart, type MonthEndChartText } from "../../charts/month-end-chart";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { lastCompleteMonth } from "../../domain/synthesis";
import { formatMonthName, formatShortMonthName } from "../../i18n/dates";
import { monthEndSeries } from "../month-end-series";
import { readChartMonths } from "../real-chart-data";
import styles from "./home.module.css";
import { readRequestDay } from "./request-day";

export async function HomeChart({ titleId }: { titleId: string }) {
  const { locale, today } = await readRequestDay();
  const [t, tReal, chartMonths] = await Promise.all([
    getTranslations("monthEndChart"),
    getTranslations("realChart"),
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
    empty: tReal("empty"),
    unconverted:
      data.unconverted.length > 0
        ? tReal("unconverted", { currencies: data.unconverted.join(", ") })
        : "",
  };

  return <MonthEndChart variant="home" titleId={titleId} data={data} text={text} />;
}

export function HomeChartSkeleton({
  title,
  titleId,
  label,
}: {
  title: string;
  titleId: string;
  label: string;
}) {
  return (
    <SkeletonRegion label={label} className="skeleton-card">
      <h2 id={titleId} className="section-title">
        {title}
      </h2>
      <SkeletonLine width="1/2" className={styles.chartHintSkeleton} />
      <SkeletonBlock className={`rounded-control ${styles.chartPlotSkeleton}`} />
    </SkeletonRegion>
  );
}
