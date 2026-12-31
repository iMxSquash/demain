"use client";

import Link from "next/link";

import { PILL_LINK_CLASS } from "../../components/pill-link";
import { monthOf } from "../../domain/synthesis";
import { rememberDay } from "./remembered-day";

interface TodayLinkProps {
  /** The view without a month: the server knows the current one, even in a tab left open overnight. */
  href: string;
  /** The month on screen, YYYY-MM. */
  month: string;
  /** YYYY-MM-DD. */
  today: string;
  label: string;
}

/** Back to today: the current month in the same view, with today selected. */
export function TodayLink({ href, month, today, label }: TodayLinkProps) {
  return (
    <Link
      href={href}
      scroll={false}
      // Only in the current month: a day kept in another one does not show there, and dropping it
      // now would move the selection of the month that is still on screen.
      onNavigate={() => {
        if (month === monthOf(today)) rememberDay(today, today);
      }}
      className={PILL_LINK_CLASS}
    >
      {label}
    </Link>
  );
}
