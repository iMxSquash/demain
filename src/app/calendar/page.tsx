import type { Metadata } from "next";
import { useTranslations } from "next-intl";

import { SkeletonBlock, SkeletonRegion } from "../../components/skeleton";
import { formatMonth } from "../../i18n/dates";
import type { SearchParams } from "../search/search-params";
import {
  CalendarFrame,
  calendarMetadata,
  type CalendarMonthData,
  type CalendarPageData,
} from "./calendar-page";
import { viewHref } from "./lines/calendar-lines-params";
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
    <CalendarFrame view="grid" searchParams={searchParams} loading={<CalendarLoading />}>
      {(calendar, data) => <CalendarGrid calendar={calendar} data={data} />}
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

function CalendarGrid({ calendar, data }: { calendar: CalendarMonthData; data: CalendarPageData }) {
  const t = useTranslations("calendar");
  const { accountNames, categoryColors, locale, today, month, query } = data;
  const isSearched = data.found !== null;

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
      noEntries: t(isSearched ? "grid.name.noMatch" : "grid.name.noEntries"),
      belowZero: t("grid.name.belowZero"),
      unplacedSurplus: t("grid.name.unplacedSurplus"),
    },
    legend: t("grid.legend"),
  };

  return (
    <MonthGrid
      month={calendar}
      locale={locale}
      today={today}
      linesHref={() => viewHref({ ...query, view: "lines" })}
      categoryColors={categoryColors}
      amountsHidden={data.amountsHidden}
      isSearched={isSearched}
      text={text}
      details={{
        accounts: accountNames,
        lines: linesTextOf(t),
        text: {
          balance: t("grid.details.balance"),
          noEntries: t(isSearched ? "grid.details.noMatch" : "grid.details.noEntries"),
        },
      }}
    />
  );
}
