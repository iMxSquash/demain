"use client";

import { useSyncExternalStore } from "react";

import { isCalendarDate } from "../../domain/account";
import { monthOf } from "../../domain/synthesis";
import { calendarHref } from "../planned/link-params";

// The day last selected in the calendar, kept by the tab: it is there when the user comes back from
// another page, and a new tab opens on today.
const STORAGE_KEY = "calendar-day";
const listeners = new Set<() => void>();

/** Calls the listener each time a day is remembered, until the function it returns is called. */
export function onDayRemembered(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Null stands for today, so that a tab left open overnight follows the day. */
export function readRememberedDay(): string | null {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  return stored !== null && isCalendarDate(stored) ? stored : null;
}

export function rememberDay(day: string, today: string): void {
  if (day === today) sessionStorage.removeItem(STORAGE_KEY);
  else sessionStorage.setItem(STORAGE_KEY, day);
  for (const listener of listeners) listener();
}

export function useRememberedDay(): string | null {
  return useSyncExternalStore(onDayRemembered, readRememberedDay, () => null);
}

/** The address of the calendar on the month of the remembered day. */
export function rememberedCalendarHref(remembered: string | null): string {
  return remembered === null ? "/calendar" : calendarHref("grid", monthOf(remembered));
}
