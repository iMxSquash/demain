/**
 * Calendar dates (YYYY-MM-DD) carry no time zone: they are read and shown as
 * UTC so that the displayed day never shifts with the zone of the viewer.
 */

export function formatCalendarDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** The weekday with the day, "Tuesday, November 17, 2026": what a screen reader says for a day. */
export function formatFullCalendarDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

// 2023-01-01 is a Sunday.
const SUNDAY_REFERENCE_DAY = 1;

/** The name of a weekday, 0 (Sunday) to 6 (Saturday). */
export function formatWeekday(weekday: number, locale: string, width: "short" | "long"): string {
  return new Intl.DateTimeFormat(locale, { weekday: width, timeZone: "UTC" }).format(
    new Date(Date.UTC(2023, 0, SUNDAY_REFERENCE_DAY + weekday)),
  );
}

/** The day and the month, "Nov 29": the year is that of the row it follows. */
export function formatDayMonth(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

const isSameYear = (date: string, other: string) => date.slice(0, 4) === other.slice(0, 4);

/** The day of a row: "Nov 29", with its year only when it is not that of `today`. */
export function formatRowDate(date: string, today: string, locale: string): string {
  return isSameYear(date, today) ? formatDayMonth(date, locale) : formatCalendarDate(date, locale);
}

/** The heading of a day, "Friday, December 11", with its year only when it is not that of `today`. */
export function formatDayHeading(date: string, today: string, locale: string): string {
  const text = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(isSameYear(date, today) ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
  return capitalizeFirst(text, locale);
}

/** `month` is "YYYY-MM". */
export function formatMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** The month name alone, "November": the day of a cell says its own month. `month` is "YYYY-MM". */
export function formatMonthName(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

/** A compact `formatMonth` for an axis label: "Jan 26". `month` is "YYYY-MM". */
export function formatShortMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
}

/** The short month name alone, "Jan": an axis whose reading gives the year. `month` is "YYYY-MM". */
export function formatShortMonthName(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}

/** The calendar date, YYYY-MM-DD, of an instant in the given IANA time zone. */
export function todayIn(timeZone: string, now: Date): string {
  // The en-CA locale writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** A date and time in the viewer's time zone: "Dec 24, 2026, 10:30 AM", "24 déc. 2026, 10:30". */
export function formatDateTime(instant: Date, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(instant);
}

/** A compact day with its weekday, "Sat, Nov 21": a row of a list that is read day by day. */
export function formatWeekdayDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** A full date on a caption line: "Tue, Dec 8, 2026", "mar. 8 déc. 2026". */
export function formatWeekdayFullDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

// From the largest: the first that divides the duration is the one a reader expects.
const DURATION_UNITS = [
  ["year", 365 * 24 * 60 * 60],
  ["day", 24 * 60 * 60],
  ["hour", 60 * 60],
  ["minute", 60],
  ["second", 1],
] as const;

/** A whole duration in its largest exact unit: "1 year", "30 days", "5 minutes". */
export function formatDuration(seconds: number, locale: string): string {
  // The fallback is for the type: 1 divides every whole number.
  const [unit, size] = DURATION_UNITS.find(([, size]) => seconds % size === 0) ?? ["second", 1];
  return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(
    seconds / size,
  );
}

/** French writes a date and a month in lower case; at the start of a line they take a capital. */
export function capitalizeFirst(text: string, locale: string): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}
