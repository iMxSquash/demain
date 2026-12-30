"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { BackLink } from "../../../components/back-link";
import { PageHeader } from "../../../components/page-header";
import { useReviewSession } from "../review-session";

/**
 * The heading of a page of the import. It takes the focus when the route opens, and again when the
 * review goes on to the next account, so a screen reader starts on it.
 */
export function ReviewHeading({
  title,
  back,
  children,
}: {
  title: string;
  back: string;
  /** Under the title. */
  children?: ReactNode;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { queue } = useReviewSession();
  const position = queue?.position ?? 0;

  useEffect(() => {
    headingRef.current?.focus();
  }, [position]);

  return (
    <PageHeader
      title={title}
      titleRef={headingRef}
      back={<BackLink href="/imports">{back}</BackLink>}
    >
      {children}
    </PageHeader>
  );
}
