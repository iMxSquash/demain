"use client";

import { useEffect } from "react";

import { dayShownIn } from "./day-shown";
import { readRememberedDay, rememberDay } from "./remembered-day";

/** Makes the month on screen, in either view, the one the calendar comes back to. */
export function KeepMonth({ month, today }: { month: string; today: string }) {
  useEffect(() => {
    rememberDay(dayShownIn(month, today, readRememberedDay()), today);
  }, [month, today]);
  return null;
}
