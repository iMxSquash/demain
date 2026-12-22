import { Amount } from "../../components/amount";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { CategoryDotSlot } from "../../components/category-dot";
import { SplitAmount } from "../../components/split-amount";
import { splitAmount } from "../../domain/money";
import { capitalizeFirst, formatFullCalendarDate } from "../../i18n/dates";
import type { CalendarDay, CalendarEntry } from "../../ledger/calendar";
import {
  BelowZero,
  EntryAmount,
  EntryNotes,
  entryViewOf,
  OccurrenceActions,
  PLANNED_ITEM_CLASS,
  StatusPill,
  surplusSentence,
  type CalendarEntryText,
  type CategoryColors,
} from "./calendar-entry";
import styles from "./calendar-entry.module.css";

const HEADING_ID = "month-grid-day-heading";
const ENTRIES_ID = "month-grid-day-entries";

interface DayDetailsProps {
  day: CalendarDay;
  /** The word "Today", on today only. */
  todayWord: string | null;
  /** The currency of the balance. */
  currency: string;
  /** The counts of entries in words, which name the list. */
  counts: string;
  accounts: { id: number; name: string }[];
  categoryColors: CategoryColors;
  locale: string;
  entryText: CalendarEntryText;
  text: { balance: string; noEntries: string; belowZero: string };
}

/**
 * The details of the chosen day (DESIGN section 26, "Day details"): one card with the balance, then
 * the entries as rows of this card. It stands beside the grid from a 1180 px page column, under it
 * below.
 */
export function DayDetails({
  day,
  todayWord,
  currency,
  counts,
  accounts,
  categoryColors,
  locale,
  entryText,
  text,
}: DayDetailsProps) {
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const nameOf = (accountId: number) => names.get(accountId) ?? String(accountId);
  const surplusLines = day.entries.flatMap((entry) => {
    const line = surplusSentence(entry, nameOf, { locale, text: entryText });
    return line === null ? [] : [{ id: entry.id, line }];
  });

  return (
    <section
      aria-labelledby={HEADING_ID}
      // Beside the grid it scrolls: Safari does not make a scroll region focusable by itself.
      tabIndex={0}
      className={`mt-6 @min-[1180px]:sticky @min-[1180px]:top-4 @min-[1180px]:mt-0 @min-[1180px]:max-h-[calc(100dvh-8rem)] @min-[1180px]:overflow-y-auto ${SURFACE_CARD_CLASS}`}
    >
      <h3 id={HEADING_ID} tabIndex={-1} data-day-heading="" className="text-title">
        {capitalizeFirst(formatFullCalendarDate(day.date, locale), locale)}
        {todayWord === null ? null : (
          <span className="ml-2 text-body text-text-muted">{todayWord}</span>
        )}
      </h3>
      {day.balance === null ? null : (
        <>
          <p className={`mt-4 ${styles.balance}`}>
            <SplitAmount parts={splitAmount(day.balance, currency, locale)} />
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-caption text-text-muted">
            <span>{text.balance}</span>
            {day.isBelowZero ? <BelowZero label={text.belowZero} /> : null}
          </p>
        </>
      )}
      {surplusLines.map(({ id, line }) => (
        <p key={id} className="mt-2 text-caption text-warning">
          <Amount>{line}</Amount>
        </p>
      ))}
      {day.entries.length === 0 ? (
        <p className="mt-6 text-text-muted">{text.noEntries}</p>
      ) : (
        <section aria-labelledby={ENTRIES_ID} className={`mt-6 ${styles.entries}`}>
          <h4 id={ENTRIES_ID} className="pb-3 text-caption text-text-muted">
            {counts}
          </h4>
          <ul role="list">
            {day.entries.map((entry) => (
              <DayEntry
                key={entry.id}
                entry={entry}
                nameOf={nameOf}
                categoryColors={categoryColors}
                locale={locale}
                text={entryText}
              />
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function DayEntry({
  entry,
  nameOf,
  categoryColors,
  locale,
  text,
}: {
  entry: CalendarEntry;
  nameOf: (accountId: number) => string;
  categoryColors: CategoryColors;
  locale: string;
  text: CalendarEntryText;
}) {
  const view = entryViewOf(entry, nameOf, categoryColors, { locale, text });

  return (
    <li
      className={`${styles.entry} border-t ${
        view.isPlanned ? PLANNED_ITEM_CLASS : "border-divider"
      }`}
    >
      <CategoryDotSlot colorKey={view.color} />
      <div className={styles.what}>
        <p className={`leading-5 wrap-anywhere ${view.isCancelled ? "line-through" : ""}`}>
          {entry.label}
        </p>
        <p className="text-caption text-text-muted">{view.account}</p>
        {/* The surplus is already said under the balance, in the same card. */}
        <EntryNotes notes={view.notes.filter(({ hasAmount }) => !hasAmount)} />
      </div>
      <div className={styles.meta}>
        <span className={`text-caption ${styles.kind}`}>{view.kind}</span>
        <span className={`empty:hidden ${styles.status}`}>
          <StatusPill status={view.status} />
        </span>
      </div>
      <span className={styles.amount}>
        <EntryAmount entry={entry} locale={locale} />
      </span>
      <OccurrenceActions entry={entry} locale={locale} text={text} backView="grid" />
    </li>
  );
}
