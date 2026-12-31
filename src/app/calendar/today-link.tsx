"use client";

import Link from "next/link";

import { PILL_LINK_CLASS } from "../../components/pill-link";
import { rememberDay } from "./remembered-day";

/** Back to today: the current month in the same view, with today selected. */
export function TodayLink({ href, today, label }: { href: string; today: string; label: string }) {
  return (
    <Link
      href={href}
      scroll={false}
      onClick={() => rememberDay(today, today)}
      className={PILL_LINK_CLASS}
    >
      {label}
    </Link>
  );
}
