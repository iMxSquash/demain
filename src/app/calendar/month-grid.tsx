import type { ReactNode } from "react";

import { Amount } from "../../components/amount";
import { CategoryDot } from "../../components/category-dot";
import { TODAY_MARK_CLASS } from "../../components/chip";
import { buildMonthGrid, DAYS_IN_WEEK, weekStartOf } from "../../components/date-picker-keyboard";
import { parseDate } from "../../domain/calendar-date";
import type { CategoryColor } from "../../domain/category";
import { formatAmount, formatDisplayAmount } from "../../domain/money";
import { formatFullCalendarDate, formatMonthName, formatWeekday } from "../../i18n/dates";
import type { CalendarDay, CalendarMonth } from "../../ledger/calendar";
import type { CategoryColors } from "./calendar-entry";
import { DayDetails } from "./day-details";
import { dayShownIn } from "./day-shown";
import type { CalendarLinesTableText } from "./lines/calendar-lines-table";
import { MonthGridClient } from "./month-grid-client";

export interface MonthGridText {
  /** Names the grid: the month and the year. */
  label: string;
  today: string;
  belowZero: string;
  unplacedSurplus: string;
  /** "2 real": the plural is the translation's job. */
  real: (count: number) => string;
  planned: (count: number) => string;
  /** The words of the name of a cell, in lower case: they sit in the middle of a sentence. */
  name: {
    today: string;
    balance: string;
    noEntries: string;
    belowZero: string;
    unplacedSurplus: string;
  };
  /** What the glyphs of a compact cell mean; drawn on a narrow column only. */
  legend: string;
}

/** What the details of a day need besides the month: the lines are the line view's. */
interface MonthGridDetails {
  accounts: { id: number; name: string }[];
  lines: Omit<CalendarLinesTableText, "caption">;
  text: { balance: string; noEntries: string };
}

export interface MonthGridProps {
  month: CalendarMonth;
  locale: string;
  /** YYYY-MM-DD. */
  today: string;
  linesHref: (date: string) => string;
  /** The dots of a day; a category missing here has none. */
  categoryColors?: CategoryColors;
  /** Hide amounts is on: the name of a cell, which cannot be blurred, drops its balance. */
  amountsHidden?: boolean;
  /** The month holds the entries a search found: a day without any steps back. */
  isSearched?: boolean;
  text: MonthGridText;
  /** Without it, a day only links to the line view. */
  details?: MonthGridDetails;
}

// The classes below switch at a 752 px column (DESIGN section 26): 7 cells of 96 px, 6 gaps of 4 px and
// the padding of the card. Tailwind reads whole class names, so the width is written in each one.
const LEGEND_ID = "month-grid-legend";

// Inside the selected cell every element turns `on-primary`: the words carry the meaning, since red,
// amber and muted text fail on the `primary` fill. The link switches its own colour so that every
// child without a colour of its own follows; the spans that set one repeat `ON_SELECTED`.
const ON_SELECTED = "group-data-[selected=true]:text-on-primary";
const FILL_ON_SELECTED = "group-data-[selected=true]:bg-on-primary";
const CELL_CLASS = [
  `relative block h-full min-h-14 rounded-[12px] px-1 pt-2 text-center text-caption ${ON_SELECTED}`,
  // The fade runs on the hover only: a theme switch never fades a colour.
  "hover-fine:bg-control hover-fine:[transition:background-color_var(--motion-duration-fade)_var(--motion-ease-enter)]",
  "group-data-[selected=true]:bg-primary group-data-[selected=true]:hover-fine:bg-primary",
  // Compact cells touch: the ring stays inside, and `focus` does not show on the `primary` fill.
  "-outline-offset-2 focus-visible:z-1 group-data-[selected=true]:outline-on-primary",
  "@min-[752px]:outline-offset-2 @min-[752px]:group-data-[selected=true]:outline-focus",
  "@min-[752px]:flex @min-[752px]:min-h-28 @min-[752px]:min-w-24 @min-[752px]:rounded-[14px] @min-[752px]:border @min-[752px]:border-divider @min-[752px]:pt-1.5 @min-[752px]:pr-2.5 @min-[752px]:pb-2.5 @min-[752px]:pl-1.5 @min-[752px]:text-left",
  "@min-[752px]:group-data-[selected=true]:border-primary",
].join(" ");
const COMPACT_ONLY = "@min-[752px]:hidden";
const WIDE_ONLY = "hidden @min-[752px]:flex";
const MAX_DOTS = 4;

interface DayView {
  day: CalendarDay;
  number: number;
  isToday: boolean;
  realCount: number;
  plannedCount: number;
  hasUnplacedSurplus: boolean;
  balance: string | null;
  /** The categories of the entries, in their order. */
  colors: CategoryColor[];
}

function dayViewOf(
  day: CalendarDay,
  { month, locale, today, categoryColors = {} }: MonthGridProps,
): DayView {
  const plannedCount = day.entries.filter((entry) => entry.kind === "planned").length;
  return {
    day,
    number: parseDate(day.date).day,
    isToday: day.date === today,
    realCount: day.entries.length - plannedCount,
    plannedCount,
    hasUnplacedSurplus: day.entries.some((entry) => entry.unplacedSurplus !== null),
    balance: day.balance === null ? null : formatDisplayAmount(day.balance, month.currency, locale),
    colors: day.entries.flatMap(({ categoryId }) =>
      categoryId === null ? [] : (categoryColors[categoryId] ?? []),
    ),
  };
}

// The counts of real and planned entries, in words; none for a kind that has no entry.
function countsOf({ realCount, plannedCount }: DayView, text: MonthGridText): string[] {
  const counts: string[] = [];
  if (realCount > 0) counts.push(text.real(realCount));
  if (plannedCount > 0) counts.push(text.planned(plannedCount));
  return counts;
}

// Everything the visible cell shows, said in one sentence: the content is hidden from the name.
function cellNameOf(
  view: DayView,
  monthName: string,
  { month, locale, text, amountsHidden = false }: MonthGridProps,
): string {
  const { day, isToday, hasUnplacedSurplus } = view;
  const parts = [`${view.number} ${monthName}`];
  if (isToday) parts.push(text.name.today);
  if (day.balance !== null && !amountsHidden) {
    parts.push(`${text.name.balance} ${formatAmount(day.balance, month.currency, locale, "code")}`);
  }
  parts.push(...countsOf(view, text));
  if (day.entries.length === 0) parts.push(text.name.noEntries);
  if (day.isBelowZero) parts.push(text.name.belowZero);
  if (hasUnplacedSurplus) parts.push(text.name.unplacedSurplus);
  return parts.join(", ");
}

function WideContent({ view, text }: { view: DayView; text: MonthGridText }) {
  const { isToday, realCount, plannedCount, colors } = view;

  return (
    <span className={`${WIDE_ONLY} min-w-0 flex-1 flex-col`}>
      <span className="flex items-center justify-between gap-1">
        <span
          className={`relative grid size-9 place-items-center text-body ${isToday ? TODAY_MARK_CLASS : ""}`}
        >
          {view.number}
        </span>
        {isToday ? <span>{text.today}</span> : null}
      </span>
      {view.balance === null ? null : (
        <span className="mt-0.5 block text-right whitespace-nowrap @min-[1000px]:text-body">
          <Amount>{view.balance}</Amount>
        </span>
      )}
      {view.day.isBelowZero ? (
        <span className={`block text-right text-negative ${ON_SELECTED}`}>{text.belowZero}</span>
      ) : null}
      {view.hasUnplacedSurplus ? (
        <span className={`block text-right text-warning ${ON_SELECTED}`}>
          {text.unplacedSurplus}
        </span>
      ) : null}
      <span className="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-1 pt-2">
        <span className="flex flex-col">
          {realCount > 0 ? <span>{text.real(realCount)}</span> : null}
          {plannedCount > 0 ? (
            <span className={`whitespace-nowrap text-text-muted ${ON_SELECTED}`}>
              <span
                aria-hidden="true"
                className="mr-1.5 inline-block w-3 border-t-[1.5px] border-dashed border-current align-middle"
              />
              {text.planned(plannedCount)}
            </span>
          ) : null}
        </span>
        {colors.length === 0 ? null : (
          <span aria-hidden="true" className="flex h-4.5 items-center gap-1">
            {colors.slice(0, MAX_DOTS).map((color, index) => (
              <CategoryDot key={index} colorKey={color} className={`block ${FILL_ON_SELECTED}`} />
            ))}
            {colors.length > MAX_DOTS ? `+${colors.length - MAX_DOTS}` : null}
          </span>
        )}
      </span>
    </span>
  );
}

// The same facts as three glyphs, always repeated in words by the name of the cell and the details.
function CompactContent({ view }: { view: DayView }) {
  return (
    <span className={`${COMPACT_ONLY} block`}>
      {view.isToday ? <span className={`absolute inset-0 ${TODAY_MARK_CLASS}`} /> : null}
      <span className="block">{view.number}</span>
      <span aria-hidden="true" className="mt-1 flex h-1.5 items-center justify-center gap-[3px]">
        {view.realCount > 0 ? <span className="size-1.5 rounded-pill bg-current" /> : null}
        {view.plannedCount > 0 ? (
          <span className="size-1.5 rounded-pill border-[1.5px] border-text-muted group-data-[selected=true]:border-on-primary" />
        ) : null}
        {view.day.isBelowZero ? (
          <span
            className={`size-1.5 rotate-45 scale-85 rounded-[1px] bg-negative ${FILL_ON_SELECTED}`}
          />
        ) : null}
      </span>
    </span>
  );
}

function DayCell({
  view,
  monthName,
  props,
}: {
  view: DayView;
  monthName: string;
  props: MonthGridProps;
}) {
  const { day, isToday } = view;
  // Drawn here, so that the page already shows it before the browser code runs.
  const isSelected = day.date === dayShownIn(props.month.month, props.today, null);
  const isMuted = props.isSearched === true && day.entries.length === 0;

  return (
    <div
      role="gridcell"
      aria-label={cellNameOf(view, monthName, props)}
      aria-current={isToday ? "date" : undefined}
      aria-selected={isSelected || undefined}
      data-selected={isSelected || undefined}
      className="group min-w-0"
    >
      <a
        href={props.linesHref(day.date)}
        data-date={day.date}
        className={`${isMuted ? "text-text-muted" : "text-text"} ${CELL_CLASS}`}
      >
        <WideContent view={view} text={props.text} />
        <CompactContent view={view} />
      </a>
    </div>
  );
}

function WeekdayRow({ weekStart, locale }: { weekStart: number; locale: string }) {
  return (
    <div role="row" className="grid grid-cols-7 @min-[752px]:gap-1">
      {Array.from({ length: DAYS_IN_WEEK }, (_, index) => {
        const weekday = (weekStart + index) % DAYS_IN_WEEK;
        return (
          <div
            key={weekday}
            role="columnheader"
            aria-label={formatWeekday(weekday, locale, "long")}
            className="flex h-8 items-center justify-center text-caption text-text-muted @min-[752px]:justify-start @min-[752px]:pl-2"
          >
            {formatWeekday(weekday, locale, "short")}
          </div>
        );
      })}
    </div>
  );
}

interface WeekRowProps {
  week: readonly string[];
  views: ReadonlyMap<string, DayView>;
  monthName: string;
  props: MonthGridProps;
}

function WeekRow({ week, views, monthName, props }: WeekRowProps) {
  return (
    <div role="row" className="grid grid-cols-7 @min-[752px]:gap-1">
      {week.map((date) => {
        const view = views.get(date);
        return view === undefined ? (
          <div key={date} role="gridcell" />
        ) : (
          <DayCell key={date} view={view} monthName={monthName} props={props} />
        );
      })}
    </div>
  );
}

/**
 * The days of a month with the end-of-day balance and the counts of entries (DESIGN sections 18 and 26).
 * Server markup that already works: every day is a link to the line view, all of them focusable.
 * `MonthGridClient` adds the single tab stop, the keyboard and the details panel.
 */
export function MonthGrid(props: MonthGridProps): ReactNode {
  const { month, locale, text, details, categoryColors = {} } = props;
  const weekStart = weekStartOf(locale);
  const monthName = formatMonthName(month.month, locale);
  const views = new Map(month.days.map((day) => [day.date, dayViewOf(day, props)]));
  const detailsByDate = Object.fromEntries(
    details === undefined
      ? []
      : [...views].map(([date, view]) => [
          date,
          <DayDetails
            key={date}
            day={view.day}
            todayWord={view.isToday ? text.today : null}
            currency={month.currency}
            counts={countsOf(view, text).join(", ")}
            accounts={details.accounts}
            categoryColors={categoryColors}
            locale={locale}
            entryText={details.lines}
            text={{ ...details.text, belowZero: text.belowZero }}
          />,
        ]),
  );

  return (
    <MonthGridClient
      key={month.month}
      month={month.month}
      weekStart={weekStart}
      today={props.today}
      details={detailsByDate}
      dayNames={Object.fromEntries(
        month.days.map(({ date }) => [date, formatFullCalendarDate(date, locale)]),
      )}
    >
      <div className="@container">
        {month.unconvertedCurrencies.length === 0 || details === undefined ? null : (
          <p className="pb-3 text-caption text-text-muted">
            {details.lines.unconverted(month.unconvertedCurrencies.join(", "))}
          </p>
        )}
        <div className="rounded-card-compact bg-surface py-3 @min-[752px]:rounded-card @min-[752px]:p-7">
          <p id={LEGEND_ID} className={`${COMPACT_ONLY} px-4 pb-2 text-caption text-text-muted`}>
            {text.legend}
          </p>
          <div
            role="grid"
            aria-label={text.label}
            aria-describedby={LEGEND_ID}
            className="flex flex-col @min-[752px]:gap-1"
          >
            <WeekdayRow weekStart={weekStart} locale={locale} />
            {buildMonthGrid(month.month, weekStart).map((week) => (
              <WeekRow
                key={week[0]}
                week={week}
                views={views}
                monthName={monthName}
                props={props}
              />
            ))}
          </div>
        </div>
      </div>
    </MonthGridClient>
  );
}
