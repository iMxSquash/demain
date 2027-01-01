"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "../../../components/button";
import { CheckLine } from "../../../components/check-line";
import { ExternalLink } from "../../../components/external-link";
import { FileInput } from "../../../components/file-input";
import { ConfirmActionButton } from "../../confirm-action-button";
import { CONTROL_CLASS, FormField } from "../../form-field";
import { findApplicationId } from "./application-file";
import { CheckStatus } from "./check-status";
import { ACTIONS_CLASS, CallbackField, NextStepLink, SetupCard } from "./setup-card";
import type { ApplicationCheck } from "./use-application-check";

export function FileStep({
  application,
  callbackUrl,
  applicationsUrl,
  hasApplication,
  mustConfirmChange,
}: {
  application: ApplicationCheck;
  callbackUrl: string;
  applicationsUrl: string;
  hasApplication: boolean;
  mustConfirmChange: boolean;
}) {
  const t = useTranslations("bank.setup");
  const common = useTranslations("common");
  const fileId = useId();
  // Read on arrival only: a save during this visit must not take the field away.
  const [isFieldShown, setIsFieldShown] = useState(!mustConfirmChange);
  const takesFocus = useRef(false);
  const { check, isChecking, hasFailed } = application;
  const problem = check === null || check.status === "ready" ? null : check.problem;
  const isRedirectMissing = problem === "redirectMissing";

  useEffect(() => {
    if (!isFieldShown || !takesFocus.current) return;
    takesFocus.current = false;
    document.getElementById(fileId)?.focus();
  }, [isFieldShown, fileId]);

  return (
    <SetupCard heading={t("file.heading")} result={check}>
      <p className="max-w-[60ch] text-text-muted">{t("file.why")}</p>
      {hasApplication && check === null ? <CheckLine>{t("file.given")}</CheckLine> : null}
      {isFieldShown ? (
        <FormField id={fileId} label={t("file.field")}>
          <FileInput
            id={fileId}
            isDropZone
            accept=".pem"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) application.sendFile(file);
            }}
          />
        </FormField>
      ) : (
        <ConfirmActionButton
          variant="secondary"
          className="self-start"
          label={t("file.change.label")}
          subject={t("file.change.subject")}
          title={t("file.change.title")}
          message={t("file.change.message")}
          confirmLabel={t("file.change.confirm")}
          action={async () => {
            takesFocus.current = true;
            setIsFieldShown(true);
          }}
        />
      )}
      <CheckStatus application={application} />
      {isRedirectMissing ? <CallbackField callbackUrl={callbackUrl} /> : null}
      {problem === "idInvalid" ? <ApplicationIdForm application={application} /> : null}
      {isRedirectMissing || problem === "unreachable" || hasFailed ? (
        <div className={ACTIONS_CLASS}>
          {isRedirectMissing ? (
            <ExternalLink href={applicationsUrl} variant="primary">
              {t("register.open")}
            </ExternalLink>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            pending={isChecking}
            pendingLabel={common("pending")}
            // After a failure, the same request: the file it was sending may not be the saved one.
            onClick={isRedirectMissing && !hasFailed ? application.checkSaved : application.retry}
          >
            {t("file.again")}
          </Button>
        </div>
      ) : null}
      {hasApplication && !isRedirectMissing ? (
        <div className={ACTIONS_CLASS}>
          <NextStepLink step={4} />
        </div>
      ) : null}
    </SetupCard>
  );
}

/** For a file whose name no longer holds the id: the same file is sent again with it. */
function ApplicationIdForm({ application }: { application: ApplicationCheck }) {
  const t = useTranslations("bank.setup");
  const common = useTranslations("common");
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isInvalid, setIsInvalid] = useState(false);

  useEffect(() => inputRef.current?.focus(), []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = inputRef.current?.value ?? "";
    const isValid = findApplicationId(typed) !== null;
    setIsInvalid(!isValid);
    if (isValid) application.sendAgain(typed);
    else inputRef.current?.focus();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col items-start gap-5">
      <div className="self-stretch">
        <FormField
          id={id}
          label={t("file.id")}
          hint={t("file.idHint")}
          error={isInvalid ? t("file.idError") : undefined}
        >
          <input
            ref={inputRef}
            id={id}
            name="applicationId"
            className={CONTROL_CLASS}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </FormField>
      </div>
      <Button type="submit" pending={application.isChecking} pendingLabel={common("pending")}>
        {t("link.check")}
      </Button>
    </form>
  );
}
