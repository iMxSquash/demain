"use client";

import { useTranslations } from "next-intl";

import { DefinitionList } from "../../../components/definition-list";
import { ExternalLink } from "../../../components/external-link";
import { ACTIONS_CLASS, NextStepLink, SetupCard } from "./setup-card";

const QUESTIONS = ["what", "sees", "cost"] as const;

export function AccountStep({ signInUrl }: { signInUrl: string }) {
  const t = useTranslations("bank.setup.account");

  return (
    <SetupCard heading={t("heading")}>
      <DefinitionList
        isStacked
        rows={QUESTIONS.map((key) => ({ term: t(`${key}.q`), value: t(`${key}.a`) }))}
      />
      <p className="max-w-[60ch]">{t("do")}</p>
      <div className={ACTIONS_CLASS}>
        <ExternalLink href={signInUrl} variant="primary">
          {t("open")}
        </ExternalLink>
        <NextStepLink step={2} />
      </div>
    </SetupCard>
  );
}
