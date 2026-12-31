"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { rememberedCalendarHref, useRememberedDay } from "../calendar/remembered-day";

type SectionLinkProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string };

function CalendarLink(props: Omit<SectionLinkProps, "href">) {
  return <Link {...props} href={rememberedCalendarHref(useRememberedDay())} />;
}

/** A link to a page of the app; the calendar opens on the month the user left it on. */
export function SectionLink({ href, ...props }: SectionLinkProps) {
  return href === "/calendar" ? <CalendarLink {...props} /> : <Link {...props} href={href} />;
}
