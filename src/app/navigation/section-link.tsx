"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { rememberedCalendarHref, useRememberedDay } from "../calendar/remembered-day";

/** A link to a page of the app; the calendar opens on the month the user left it on. */
export function SectionLink({ href, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const remembered = useRememberedDay();

  return (
    <Link {...props} href={href === "/calendar" ? rememberedCalendarHref(remembered) : href} />
  );
}
