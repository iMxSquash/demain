"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { BackLink } from "../../../components/back-link";
import { PageHeader } from "../../../components/page-header";

/** The page heading takes the focus when the route opens, so a screen reader starts on it. */
export function ReviewHeading() {
  const t = useTranslations("imports.staged");
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <PageHeader
      title={t("title")}
      titleRef={headingRef}
      back={<BackLink href="/imports">{t("backToImport")}</BackLink>}
    />
  );
}
