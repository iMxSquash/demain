import { List } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";

import { Amount } from "../../../components/amount";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { CategoryDotSlot } from "../../../components/category-dot";
import { DataTable, EmptyState } from "../../../components/data-display";
import { formatDisplayAmount } from "../../../domain/money";
import { formatCalendarDate, formatWeekdayDate } from "../../../i18n/dates";
import type { CalendarEntry, CalendarMonth } from "../../../ledger/calendar";
import type { CalendarBackView } from "../../planned/link-params";
import {
  BelowZero,
  EntryAmount,
  EntryNotes,
  entryViewOf,
  PLANNED_ITEM_CLASS,
  OccurrenceActions,
  StatusPill,
  type CalendarEntryText,
  type CategoryColors,
  type EntryView,
} from "../calendar-entry";
import { AddTransactionLink } from "../../transactions/add-transaction-link";
import styles from "../calendar-entry.module.css";

export interface CalendarLinesTableText extends CalendarEntryText {
  caption: string;
  columns: {
    date: string;
    description: string;
    account: string;
    kind: string;
    status: string;
    amount: string;
    balance: string;
  };
  belowZero: string;
  belowZeroFrom: (date: string) => string;
  empty: string;
  unconverted: (currencies: string) => string;
}

export interface CalendarLinesTableProps {
  month: CalendarMonth;
  accounts: { id: number; name: string }[];
  /** A category missing here has no dot. */
  categoryColors?: CategoryColors;
  locale: string;
  text: CalendarLinesTableText;
  /** The view the "Link a transaction" page goes back to. */
  backView: CalendarBackView;
  /** The month holds the entries a search found: an empty one is not an invitation to add. */
  isSearched?: boolean;
}

// The table and the list swap at a 1088 px page column (DESIGN section 26, "Owner adjustments").
const TABLE_CLASS = "hidden @min-[1088px]:block";
const LIST_CLASS = "@min-[1088px]:hidden";

// The table styles its own rows: `!` is what lets the dashed top border win over its solid hairline.
const PLANNED_ROW_CLASS = "border-dashed! border-border-control! text-text-muted";

interface Line {
  entry: CalendarEntry;
  view: EntryView;
  /** The end-of-day balance, on the last line of a day only. */
  balance: { amount: string; isBelowZero: boolean } | null;
}

// Only the days that have entries have lines. Each line is read once and drawn by both layouts.
function linesOf({
  month,
  accounts,
  categoryColors = {},
  locale,
  text,
}: CalendarLinesTableProps): Line[] {
  const names = new Map(accounts.map((account) => [account.id, account.name]));
  const nameOf = (accountId: number) => names.get(accountId) ?? String(accountId);
  return month.days.flatMap((day) =>
    day.entries.map((entry, index) => ({
      entry,
      view: entryViewOf(entry, nameOf, categoryColors, { locale, text }),
      balance:
        index === day.entries.length - 1 && day.balance !== null
          ? {
              amount: formatDisplayAmount(day.balance, month.currency, locale),
              isBelowZero: day.isBelowZero,
            }
          : null,
    })),
  );
}

type RowProps = { line: Line } & Pick<CalendarLinesTableProps, "locale" | "text" | "backView">;

const lineTextClass = ({ view }: Line) =>
  view.isPlanned || view.isCancelled ? "text-text-muted" : "text-text";

function TableRow({ line, locale, text, backView }: RowProps) {
  const { entry, view, balance } = line;

  return (
    <tr className={view.isPlanned ? PLANNED_ROW_CLASS : lineTextClass(line)}>
      <td>{formatWeekdayDate(entry.date, locale)}</td>
      <th scope="row">
        <span className="flex items-center gap-3">
          <CategoryDotSlot colorKey={view.color} />
          <span className="min-w-0">
            <span className={view.isCancelled ? "line-through" : ""}>{entry.label}</span>
            <EntryNotes notes={view.notes} />
          </span>
        </span>
      </th>
      <td className="whitespace-normal!">{view.account}</td>
      <td className="whitespace-normal!">{view.kind}</td>
      <td>
        <StatusPill status={view.status} />
      </td>
      <td className="text-right">
        <EntryAmount entry={entry} locale={locale} />
      </td>
      <td className="text-right text-text">
        {balance === null ? null : (
          <>
            <Amount>{balance.amount}</Amount>
            {balance.isBelowZero ? <BelowZero label={text.belowZero} className="block" /> : null}
          </>
        )}
      </td>
      <td>
        <OccurrenceActions entry={entry} locale={locale} text={text} backView={backView} />
      </td>
    </tr>
  );
}

/** The column headings, shared with the loading skeleton so that they cannot drift apart. */
export function CalendarLinesHead({ columns }: { columns: CalendarLinesTableText["columns"] }) {
  const common = useTranslations("common");

  return (
    <thead>
      <tr>
        <th scope="col" className="w-24">
          {columns.date}
        </th>
        <th scope="col">{columns.description}</th>
        <th scope="col" className="w-34">
          {columns.account}
        </th>
        <th scope="col" className="w-24">
          {columns.kind}
        </th>
        <th scope="col" className="w-30">
          {columns.status}
        </th>
        <th scope="col" className="w-28 text-right">
          {columns.amount}
        </th>
        <th scope="col" className="w-36 text-right whitespace-normal!">
          {columns.balance}
        </th>
        <th scope="col" className="w-41">
          <span className="sr-only">{common("actions")}</span>
        </th>
      </tr>
    </thead>
  );
}

type LinesProps = { lines: Line[] } & Pick<CalendarLinesTableProps, "locale" | "text" | "backView">;

function LinesTable({ lines, locale, text, backView }: LinesProps) {
  return (
    <div className={`${TABLE_CLASS} ${styles.table}`}>
      <DataTable caption={text.caption} roundsRows>
        <CalendarLinesHead columns={text.columns} />
        <tbody>
          {lines.map((line) => (
            <TableRow
              key={line.entry.id}
              line={line}
              locale={locale}
              text={text}
              backView={backView}
            />
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

function ListEntry({ line, locale, text, backView }: RowProps) {
  const { entry, view, balance } = line;

  return (
    <li
      className={`grid grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t py-3 *:not-first:col-start-2 ${
        view.isPlanned ? PLANNED_ITEM_CLASS : `border-divider ${lineTextClass(line)}`
      }`}
    >
      <CategoryDotSlot colorKey={view.color} />
      <p className="wrap-anywhere">
        <span className="text-caption text-text-muted">
          {formatWeekdayDate(entry.date, locale)}
        </span>{" "}
        <span className={view.isCancelled ? "line-through" : ""}>{entry.label}</span>
      </p>
      <span className="col-start-3! text-right">
        <EntryAmount entry={entry} locale={locale} />
      </span>
      <div className="col-end-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-caption text-text-muted">
        <span>{view.kind}</span>
        <span aria-hidden="true">·</span>
        <span>{view.account}</span>
        <StatusPill status={view.status} />
      </div>
      {view.notes.length === 0 ? null : (
        <div className="col-end-4">
          <EntryNotes notes={view.notes} />
        </div>
      )}
      {balance === null ? null : (
        <p className="col-end-4 text-caption text-text-muted">
          {text.columns.balance}{" "}
          <span className="text-text">
            <Amount>{balance.amount}</Amount>
          </span>
          {balance.isBelowZero ? <BelowZero label={text.belowZero} className="ml-2" /> : null}
        </p>
      )}
      <div className="col-end-4 empty:hidden">
        <OccurrenceActions entry={entry} locale={locale} text={text} backView={backView} />
      </div>
    </li>
  );
}

function LinesList({ lines, locale, text, backView }: LinesProps) {
  return (
    <div className={LIST_CLASS}>
      <h2 className="pb-3 text-caption text-text-muted">{text.caption}</h2>
      <ul role="list">
        {lines.map((line) => (
          <ListEntry
            key={line.entry.id}
            line={line}
            locale={locale}
            text={text}
            backView={backView}
          />
        ))}
      </ul>
    </div>
  );
}

/**
 * The entries of a month, day by day, with the balance at the end of each day (DESIGN sections 18
 * and 26), in one card. A table for a wide column, a list for a narrow one: both are in the page and
 * a container query shows one.
 */
export function CalendarLinesTable(props: CalendarLinesTableProps) {
  const { month, locale, text, backView, isSearched = false } = props;
  const lines = linesOf(props);

  return (
    <div className="@container flex flex-col gap-3">
      {month.firstDayBelowZero === null ? null : (
        <p className="text-negative">
          {text.belowZeroFrom(formatCalendarDate(month.firstDayBelowZero, locale))}
        </p>
      )}
      {month.unconvertedCurrencies.length === 0 ? null : (
        <p className="text-caption text-text-muted">
          {text.unconverted(month.unconvertedCurrencies.join(", "))}
        </p>
      )}
      {/* `data-card`: the table drops its own card inside this one. */}
      <div data-card="" className={SURFACE_CARD_CLASS}>
        {lines.length === 0 ? (
          <EmptyState icon={List} action={isSearched ? undefined : <AddTransactionLink />}>
            {text.empty}
          </EmptyState>
        ) : (
          <>
            <LinesTable lines={lines} locale={locale} text={text} backView={backView} />
            <LinesList lines={lines} locale={locale} text={text} backView={backView} />
          </>
        )}
      </div>
    </div>
  );
}
