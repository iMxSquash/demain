"use client";

import { CheckCircle, Circle, XCircle } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";

import { Icon } from "../../../components/icon";
import { outcomesOf } from "./setup-check";
import type { ApplicationCheck } from "./use-application-check";

const OUTCOME = {
  passed: { icon: CheckCircle, color: "" },
  failed: { icon: XCircle, color: "text-negative" },
  unknown: { icon: Circle, color: "text-text-muted" },
} as const;

/** The live region of the check: always in the page, so that what it says is announced. */
export function CheckStatus({
  application: { check, isChecking, hasFailed },
  showsInactive = false,
}: {
  application: ApplicationCheck;
  /** "No account is linked yet" is news on step 4 only. */
  showsInactive?: boolean;
}) {
  const t = useTranslations("bank.setup");

  function content() {
    if (isChecking) return <p>{t("file.checking")}</p>;
    if (hasFailed) return <p>{t("file.failed")}</p>;
    if (check === null || check.status === "ready") return null;
    const { problem } = check;
    if (problem === "inactive" && !showsInactive) return null;

    return (
      <>
        {problem === "unreachable" || problem === "inactive" ? null : (
          <ul role="list" aria-label={t("checks.label")} className="flex flex-col gap-3">
            {outcomesOf(problem).map(({ key, outcome }) => (
              <li key={key} className="flex items-start gap-3">
                <span className={`mt-px shrink-0 ${OUTCOME[outcome].color}`}>
                  <Icon icon={OUTCOME[outcome].icon} />
                </span>
                <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                  {t(`checks.${key}`)}
                  <span className="shrink-0 text-caption text-text-muted">
                    {t(`checks.outcome.${outcome}`)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="max-w-[60ch]">{t(`problems.${problem}`)}</p>
      </>
    );
  }

  return (
    // Empty, it takes back the gap of the card: hidden, it would not announce what comes.
    <div role="status" className="flex flex-col gap-3 empty:-mt-5">
      {content()}
    </div>
  );
}
