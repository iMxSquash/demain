"use client";

import { useCalendarDay } from "./remembered-day";

/** Makes the month of the line view, which selects no day, the one the calendar comes back to. */
export function KeepMonth({ month, today }: { month: string; today: string }) {
  useCalendarDay(month, today);
  return null;
}
