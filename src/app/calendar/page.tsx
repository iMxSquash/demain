import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SkeletonBlock, SkeletonRegion } from "../../components/skeleton";
import { formatMonth } from "../../i18n/dates";
import {
  CalendarFrame,
  calendarMetadata,
  CalendarMonthSection,
  loadCalendarPage,
  viewHref,
  type SearchParams,
} from "./calendar-page";
import { linesTextOf } from "./lines/calendar-lines-text";
import { MonthGrid, type MonthGridText } from "./month-grid";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  return calendarMetadata(searchParams, "grid");
}

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <CalendarFrame loading={<CalendarLoading />}>
      <CalendarData searchParams={searchParams} />
    </CalendarFrame>
  );
}

function CalendarLoading() {
  const t = useTranslations("calendar");

  return (
    <SkeletonRegion label={t("grid.loadingLabel")}>
      <SkeletonBlock className="h-96 rounded-card" />
    </SkeletonRegion>
  );
}

async function CalendarData({ searchParams }: { searchParams: SearchParams }) {
  const [t, data] = await Promise.all([
    getTranslations("calendar"),
    loadCalendarPage(searchParams),
  ]);
  const { accountNames, categoryColors, locale, today, month, selectedKey } = data;

  const text: MonthGridText = {
    label: formatMonth(month, locale),
    today: t("grid.today"),
    belowZero: t("grid.belowZero"),
    unplacedSurplus: t("grid.unplacedSurplus"),
    real: (count) => t("grid.real", { count }),
    planned: (count) => t("grid.planned", { count }),
    name: {
      today: t("grid.name.today"),
      balance: t("grid.name.balance"),
      noEntries: t("grid.name.noEntries"),
      belowZero: t("grid.name.belowZero"),
      unplacedSurplus: t("grid.name.unplacedSurplus"),
    },
    legend: t("grid.legend"),
  };

  return (
    <CalendarMonthSection view="grid" data={data}>
      {(calendar) => (
        <MonthGrid
          month={calendar}
          locale={locale}
          today={today}
          linesHref={() => viewHref("lines", month, selectedKey)}
          categoryColors={categoryColors}
          amountsHidden={data.amountsHidden}
          text={text}
          details={{
            accounts: accountNames,
            lines: linesTextOf(t),
            text: { balance: t("grid.details.balance"), noEntries: t("grid.details.noEntries") },
          }}
        />
      )}
    </CalendarMonthSection>
  );
}
