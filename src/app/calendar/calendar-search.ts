import { fuzzySearch } from "../../domain/fuzzy-search";
import type { CalendarEntry, CalendarMonth } from "../../ledger/calendar";
import { foundOf, isSearching, type Found } from "../search/found";
import type { EntrySearch } from "./lines/calendar-lines-params";

/** The month with the entries a search finds. The balances stay the ones of every entry. */
export function searchCalendarMonth(
  month: CalendarMonth,
  { q, kind, category }: EntrySearch,
  accountNameOf: (accountId: number) => string,
): { calendar: CalendarMonth; found: Found | null } {
  if (!isSearching({ q, kind, category })) return { calendar: month, found: null };
  const searchedTextOf = (entry: CalendarEntry) =>
    [
      entry.label,
      entry.categoryName ?? "",
      accountNameOf(entry.accountId),
      entry.destinationAccountId === null ? "" : accountNameOf(entry.destinationAccountId),
    ].join(" ");
  const result = fuzzySearch(
    month.days
      .flatMap((day) => day.entries)
      .filter(
        (entry) =>
          (kind === "" || entry.kind === kind) &&
          (category === "" || String(entry.categoryId) === category),
      ),
    q,
    searchedTextOf,
  );
  const matches = new Set(result.matches);
  return {
    calendar: {
      ...month,
      days: month.days.map((day) => ({
        ...day,
        entries: day.entries.filter((entry) => matches.has(entry)),
      })),
    },
    found: foundOf(result),
  };
}
