import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";

import { SkeletonDataTable, SkeletonRegion } from "../../../components/skeleton";
import { formatMonth } from "../../../i18n/dates";
import {
  CalendarFrame,
  calendarMetadata,
  CalendarMonthSection,
  loadCalendarPage,
  type SearchParams,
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
    <CalendarFrame loading={<CalendarLoading />}>
      <CalendarData searchParams={searchParams} />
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

async function CalendarData({ searchParams }: { searchParams: SearchParams }) {
  const [t, data] = await Promise.all([
    getTranslations("calendar"),
    loadCalendarPage(searchParams),
  ]);
  const { accountNames, categoryColors, locale, month } = data;

  return (
    <CalendarMonthSection view="lines" data={data}>
      {(calendar) => (
        <CalendarLinesTable
          month={calendar}
          accounts={accountNames}
          categoryColors={categoryColors}
          locale={locale}
          text={{
            ...linesTextOf(t),
            caption: t("lines.caption", { month: formatMonth(month, locale) }),
          }}
          backView="lines"
        />
      )}
    </CalendarMonthSection>
  );
}
