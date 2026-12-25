"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useId, useState } from "react";

import { Button } from "../../components/button";
import { Checkbox } from "../../components/checkbox";
import { DefinitionList } from "../../components/definition-list";
import { Notice } from "../../components/notice";
import type { UpdateStatus } from "../../ledger/update-check";
import { runningStepOf, type UpdaterView } from "../../domain/update-protocol";
import type { InstallKind } from "../../storage/env";
import { SavedChoice } from "../saved-choice";
import { checkForUpdateAction, saveDailyUpdateCheckAction } from "../updates/actions";
import type { LastUpdate } from "../updates/update-status";
import { InstallUpdate } from "./install-update";

interface UpdatesPanelProps {
  install: InstallKind;
  version: string;
  isDaily: boolean;
  lastCheck: { iso: string; label: string } | null;
  outcome: UpdateStatus["outcome"];
  update: UpdateStatus["update"];
  updater: UpdaterView | null;
  lastUpdate: LastUpdate | null;
}

export function UpdatesPanel({
  install,
  version,
  isDaily,
  lastCheck,
  outcome,
  update,
  updater,
  lastUpdate,
}: UpdatesPanelProps) {
  const t = useTranslations("settings.updates");
  const privacyId = useId();
  const isUpdating = runningStepOf(updater) !== null;
  const [result, checkAction, isPending] = useActionState<{ checked: boolean } | null, FormData>(
    async () => {
      try {
        return await checkForUpdateAction();
      } catch (error) {
        console.error("Update check failed", error);
        return { checked: false };
      }
    },
    null,
  );
  // Next keeps the state of a page that was left: a failure from an earlier visit must not return.
  const [dismissed, setDismissed] = useState(result);
  useEffect(() => () => setDismissed(result), [result]);
  const showNotStored = !isPending && result?.checked === false && dismissed !== result;

  return (
    <>
      <DefinitionList
        rows={[
          { term: t("installed"), value: version },
          {
            term: t("lastCheck"),
            value:
              lastCheck === null ? (
                t("never")
              ) : (
                <time dateTime={lastCheck.iso}>{lastCheck.label}</time>
              ),
          },
        ]}
      />

      <InstallUpdate
        install={install}
        installedVersion={version}
        update={update}
        updater={updater}
        lastUpdate={lastUpdate}
      />

      {isUpdating ? null : (
        <div className="flex flex-col gap-3">
          <form action={checkAction}>
            <Button type="submit" variant="secondary" pending={isPending}>
              {t("check")}
            </Button>
          </form>
          <div role="status" className="min-h-5">
            {isPending ? (
              <p className="text-caption text-text-muted">{t("checking")}</p>
            ) : outcome === "found" ? (
              <p className="text-caption text-text-muted">
                {t(update === null ? "outcomes.upToDate" : "outcomes.available")}
              </p>
            ) : outcome === null ? null : (
              <Notice>{t(`outcomes.${outcome}`)}</Notice>
            )}
          </div>
          {showNotStored ? <Notice tone="error">{t("notStored")}</Notice> : null}
        </div>
      )}

      <SavedChoice stored={String(isDaily)} save={saveDailyUpdateCheckAction}>
        {(chosen, choose) => (
          <>
            <Checkbox
              name="dailyUpdateCheck"
              value="true"
              autoComplete="off"
              checked={chosen === "true"}
              onChange={(event) => choose(String(event.target.checked))}
              label={t("daily")}
              aria-describedby={privacyId}
            />
            <p id={privacyId} className="max-w-[60ch] pl-8 text-caption text-text-muted">
              {t("privacy")}
            </p>
          </>
        )}
      </SavedChoice>
    </>
  );
}
