import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { connection } from "next/server";

import { formatShortMonth, todayIn } from "../i18n/dates";
import { requireSession } from "./auth/session";
import { monthEndSeries } from "./month-end-series";
import { readChartMonths } from "./real-chart-data";
import { RealChartView } from "./real-chart-view";

/**
 * The main chart: month-end totals of the checking and savings accounts, real
 * up to the last complete month, then the dated planned items from the current
 * month on, with the equivalent data table. See DOMAIN, the real chart.
 * Nothing else is estimated (ADR-011): without a planned item still to come,
 * the planned part stays hidden.
 */
export async function RealChart() {
  await requireSession();
  // The chart reads the database and the clock: it must run per request.
  await connection();
  const [t, kinds, locale, timeZone] = await Promise.all([
    getTranslations("realChart"),
    getTranslations("accounts.kinds"),
    getLocale(),
    getTimeZone(),
  ]);
  const chartMonths = await readChartMonths(todayIn(timeZone, new Date()));
  const { referenceCurrency } = chartMonths;
  const { todayIndex, months, series, unconverted } = monthEndSeries(chartMonths, {
    locale,
    labels: { checking: kinds("checking"), savings: kinds("savings") },
    formatTick: formatShortMonth,
  });
  const kindText = {
    real: t("kinds.real"),
    realToday: t("kinds.realToday"),
    planned: t("kinds.planned"),
    upToToday: t("upToToday"),
    plannedAhead: t("plannedAhead"),
    today: t("today"),
  };

  return (
    <section aria-labelledby="real-chart-heading" className="mt-8 flex flex-col gap-4">
      <h2 id="real-chart-heading" className="text-title font-medium">
        {t("heading")}
      </h2>
      <p>{t("intro", { currency: referenceCurrency })}</p>

      {unconverted.length > 0 ? (
        <p role="status">{t("unconverted", { currencies: unconverted.join(", ") })}</p>
      ) : null}

      {chartMonths.months.length === 0 ? (
        <p>{t("empty")}</p>
      ) : (
        <RealChartView
          label={t("chartLabel")}
          hint={t("hint")}
          currency={referenceCurrency}
          locale={locale}
          months={months}
          todayIndex={todayIndex}
          series={series}
          tableHeading={t("tableHeading")}
          text={{
            ...kindText,
            caption: t("tableCaption", { currency: referenceCurrency }),
            month: t("columns.month"),
            kind: t("columns.kind"),
            horizonLegend: t("horizon.legend"),
            horizonOptions: {
              3: t("horizon.months3"),
              6: t("horizon.months6"),
              12: t("horizon.months12"),
            },
          }}
        />
      )}
    </section>
  );
}
