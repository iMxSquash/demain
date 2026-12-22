"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { BackLink } from "../../../components/back-link";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { useReviewSession } from "../review-session";

/**
 * The page heading takes the focus when the route opens, so a screen reader starts on it. The
 * introduction shows only when there is something to review.
 */
export function ReviewHeading() {
  const t = useTranslations("imports.staged");
  const { review } = useReviewSession();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <PageHeader
      title={t("title")}
      titleRef={headingRef}
      back={<BackLink href="/imports">{t("backToImport")}</BackLink>}
    >
      {review === null ? null : <p className={INTRO_CLASS}>{t("intro")}</p>}
    </PageHeader>
  );
}
