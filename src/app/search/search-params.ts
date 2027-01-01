import { isCalendarDate } from "../../domain/account";

// The search of a list lives in the address of its page: every value is a text, empty when it is not
// set. The address is typed by anyone: a value that is not expected is dropped.

export type SearchParam = string | string[] | undefined;

/** What Next.js gives to a page. */
export type SearchParams = Promise<Record<string, SearchParam>>;

/** A label is shorter: a longer text would only cost time. */
export const MAX_SEARCH_LENGTH = 100;

/** The id of a record, as text. */
export const ID_PATTERN = /^[1-9]\d{0,14}$/;

/** Kept as typed, spaces included: the field shows it while the user is still typing. */
export function parseSearchText(value: SearchParam): string {
  return typeof value === "string" ? value.slice(0, MAX_SEARCH_LENGTH) : "";
}

export function parseChoice<T extends string>(value: SearchParam, choices: readonly T[]): T | "" {
  return choices.find((choice) => choice === value) ?? "";
}

export function parseIdParam(value: SearchParam): string {
  return typeof value === "string" && ID_PATTERN.test(value) ? value : "";
}

export function parseDateParam(value: SearchParam): string {
  return typeof value === "string" && isCalendarDate(value) ? value : "";
}

/** The address of a page with the values that are set. */
export function hrefWith(path: string, values: Record<string, string>): string {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value !== ""));
  return query.size === 0 ? path : `${path}?${query}`;
}
