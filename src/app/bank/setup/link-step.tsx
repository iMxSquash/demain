"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect } from "react";

import { Button } from "../../../components/button";
import { buttonClass } from "../../../components/button-class";
import { CopyField } from "../../../components/copy-field";
import { ExternalLink } from "../../../components/external-link";
import { CheckStatus } from "./check-status";
import { ACTIONS_CLASS, fieldName, pressedName, SetupCard } from "./setup-card";
import { setupStepPath } from "./setup-steps";
import type { ApplicationCheck } from "./use-application-check";

export function LinkStep({
  application,
  callbackUrl,
  applicationsUrl,
  banks,
}: {
  application: ApplicationCheck;
  callbackUrl: string;
  applicationsUrl: string;
  banks: string;
}) {
  const t = useTranslations("bank.setup");
  const common = useTranslations("common");
  const { check, isChecking } = application;
  const isReady = check?.status === "ready";

  // No dependency list: the listener always calls the current check, which keeps its own pace.
  useEffect(() => {
    if (isReady) return;
    function handleVisibility() {
      if (document.visibilityState === "visible") application.checkIfDue();
    }
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  });

  if (isReady) {
    return (
      <SetupCard key="ready" heading={t("ready.heading")}>
        <p className="max-w-[60ch]">{t("ready.delete")}</p>
        <div className={ACTIONS_CLASS}>
          <Link href="/bank" className={buttonClass("primary")}>
            {t("ready.next")}
          </Link>
        </div>
      </SetupCard>
    );
  }

  return (
    <SetupCard key="link" heading={t("link.heading")} result={check}>
      <ol className="flex list-decimal flex-col gap-4 pl-5 marker:text-text-muted">
        <li>{t.rich("link.press", { name: pressedName })}</li>
        <li>{t("link.choose")}</li>
        <li>{t("link.approve")}</li>
      </ol>
      <p className="max-w-[60ch]">{t("link.twice")}</p>
      <p className="max-w-[60ch] text-text-muted">{t("link.banks", { banks })}</p>
      <CheckStatus application={application} showsInactive />
      {check?.status === "todo" && check.problem === "redirectMissing" ? (
        <CopyField
          label={t.rich("register.fields.redirect", { name: fieldName })}
          value={callbackUrl}
        />
      ) : null}
      {check?.status === "refused" && check.problem !== "unreachable" ? (
        <Link href={setupStepPath(3)} className={`self-start ${buttonClass("secondary")}`}>
          {t("link.giveFile")}
        </Link>
      ) : null}
      <div className={ACTIONS_CLASS}>
        <ExternalLink href={applicationsUrl} variant="primary">
          {t("register.open")}
        </ExternalLink>
        <Button
          type="button"
          variant="secondary"
          pending={isChecking}
          pendingLabel={common("pending")}
          onClick={application.checkSaved}
        >
          {t("link.check")}
        </Button>
      </div>
    </SetupCard>
  );
}
