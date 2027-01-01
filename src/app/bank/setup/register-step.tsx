"use client";

import { useTranslations } from "next-intl";

import { CopyField } from "../../../components/copy-field";
import { ExternalLink } from "../../../components/external-link";
import { FIELD_LABEL_CLASS } from "../../form-field";
import { ACTIONS_CLASS, fieldName, NextStepLink, pressedName, SetupCard } from "./setup-card";

// Typed as they are on an English website: data, not interface text.
const APPLICATION_NAME = "Demain";
const APPLICATION_DESCRIPTION = "Personal budget, for my own accounts";

export function RegisterStep({
  callbackUrl,
  applicationsUrl,
  policiesUrl,
}: {
  callbackUrl: string;
  applicationsUrl: string;
  policiesUrl: string;
}) {
  const t = useTranslations("bank.setup.register");
  const fields = [
    { key: "name", value: APPLICATION_NAME },
    { key: "redirect", value: callbackUrl },
    { key: "description", value: APPLICATION_DESCRIPTION },
    { key: "policies", value: policiesUrl },
  ] as const;

  return (
    <SetupCard heading={t("heading")}>
      <ol className="flex list-decimal flex-col gap-4 pl-5 marker:text-text-muted">
        <li>
          {t.rich("production", { name: pressedName })}
          <p className="text-caption text-text-muted">{t.rich("sandbox", { name: fieldName })}</p>
        </li>
        <li>{t.rich("key", { name: pressedName })}</li>
        <li>
          {t("values")}
          <div className="mt-4 flex flex-col gap-6">
            {fields.map(({ key, value }) => (
              <CopyField
                key={key}
                label={t.rich(`fields.${key}`, { name: fieldName })}
                value={value}
              />
            ))}
            <div className="flex flex-col gap-1.5">
              <p className={FIELD_LABEL_CLASS}>{t.rich("fields.email", { name: fieldName })}</p>
              <p>{t("email")}</p>
            </div>
          </div>
        </li>
        <li>{t.rich("submit", { name: pressedName })}</li>
      </ol>
      <div className={ACTIONS_CLASS}>
        <ExternalLink href={applicationsUrl} variant="primary">
          {t("open")}
        </ExternalLink>
        <NextStepLink step={3} />
      </div>
    </SetupCard>
  );
}
