"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { buttonClass } from "../../../components/button-class";
import { CopyField } from "../../../components/copy-field";
import { PageSection } from "../../../components/page-section";
import { setupStepPath, type SetupStep } from "./setup-steps";

export const ACTIONS_CLASS = "flex flex-wrap items-center gap-3";
export const INSTRUCTIONS_CLASS = "flex list-decimal flex-col gap-4 pl-5 marker:text-text-muted";

/** The card of one step: arriving on the step moves the focus to its heading. */
export function SetupCard({
  heading,
  result,
  children,
}: {
  heading: string;
  /** What a check answered: a new one can remove the control that had the focus. */
  result?: unknown;
  children: ReactNode;
}) {
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => headingRef.current?.focus(), []);
  useEffect(() => {
    if (document.activeElement === document.body) headingRef.current?.focus();
  }, [result]);

  return (
    <PageSection id={id} heading={heading} headingRef={headingRef} card>
      {children}
    </PageSection>
  );
}

export function NextStepLink({ step }: { step: SetupStep }) {
  const t = useTranslations("bank.setup");

  return (
    <Link href={setupStepPath(step)} className={buttonClass("secondary")}>
      {t("next")}
    </Link>
  );
}

/** The return address, to copy: the field of Enable Banking it goes in is its label. */
export function CallbackField({ callbackUrl }: { callbackUrl: string }) {
  const t = useTranslations("bank.setup.register.fields");

  return <CopyField label={t.rich("redirect", { name: fieldName })} value={callbackUrl} />;
}

// The fields and buttons of Enable Banking keep their English names, as read on that website.
export function fieldName(chunks: ReactNode) {
  return <span lang="en">{chunks}</span>;
}

/** The same, for a name the user is to press. */
export function pressedName(chunks: ReactNode) {
  return (
    <span lang="en" className="font-medium">
      {chunks}
    </span>
  );
}
