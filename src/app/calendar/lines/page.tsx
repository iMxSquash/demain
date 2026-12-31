import type { Metadata } from "next";
import { useTranslations } from "next-intl";

import { SkeletonDataTable, SkeletonRegion } from "../../../components/skeleton";
import { formatMonth } from "../../../i18n/dates";
import type { SearchParams } from "../../search/search-params";
import {
  CalendarFrame,
  calendarMetadata,
  type CalendarMonthData,
  type CalendarPageData,
} from "../calendar-page";
import { CalendarLinesHead, CalendarLinesTable } from "./calendar-lines-table";
import { columnsText, linesTextOf } from "./calendar-lines-text";

const SKELETON_ROWS = 6;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  return calendarMetadata(searchParams, "lines");
}

export default function CalendarLinesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <CalendarFrame view="lines" searchParams={searchParams} loading={<CalendarLoading />}>
      {(calendar, data) => <CalendarLines calendar={calendar} data={data} />}
    </CalendarFrame>
  );
}

function CalendarLoading() {
  const t = useTranslations("calendar");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("lines.loadingCaption")}
        head={<CalendarLinesHead columns={columnsText(t)} />}
        columns={["start", "start", "start", "start", "start", "end", "end", "start"]}
        rows={SKELETON_ROWS}
      />
    </SkeletonRegion>
  );
}

function CalendarLines({
  calendar,
  data,
}: {
  calendar: CalendarMonthData;
  data: CalendarPageData;
}) {
  const t = useTranslations("calendar");
  const { accountNames, categoryColors, locale, month } = data;

  return (
    <CalendarLinesTable
      month={calendar}
      accounts={accountNames}
      categoryColors={categoryColors}
      locale={locale}
      text={{
        ...linesTextOf(t),
        caption: t("lines.caption", { month: formatMonth(month, locale) }),
        ...(data.found === null ? {} : { empty: t("lines.noMatch") }),
      }}
      backView="lines"
      isSearched={data.found !== null}
    />
  );
}
