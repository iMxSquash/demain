"use client";

import { useTranslations } from "next-intl";

import { WRAPPING_LINK_CLASS } from "../../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { Notice } from "../../../components/notice";
import { StepProgress } from "../../../components/step-progress";
import { AccountStep } from "./account-step";
import { FileStep } from "./file-step";
import { LinkStep } from "./link-step";
import { RegisterStep } from "./register-step";
import { SETUP_STEPS, type SetupStep } from "./setup-steps";
import { useApplicationCheck } from "./use-application-check";

interface StepsProps {
  step: SetupStep;
  callbackUrl: string;
  hasApplication: boolean;
  /** A bank is connected with the saved file. */
  mustConfirmChange: boolean;
  signInUrl: string;
  applicationsUrl: string;
  policiesUrl: string;
  /** The names of the supported banks, already joined. */
  banks: string;
}

/** The assistant, or only what to do first when Enable Banking would refuse this address. */
export function SetupAssistant(props: StepsProps | { blockedHelpUrl: string }) {
  return "blockedHelpUrl" in props ? (
    <BlockedAddress helpUrl={props.blockedHelpUrl} />
  ) : (
    <Steps {...props} />
  );
}

function BlockedAddress({ helpUrl }: { helpUrl: string }) {
  const t = useTranslations("bank.setup.address");

  return (
    <div className={`flex flex-col items-start gap-5 ${SURFACE_CARD_CLASS}`}>
      <Notice>{t("blocked")}</Notice>
      <a href={helpUrl} rel="noreferrer" className={WRAPPING_LINK_CLASS}>
        {t("help")}
      </a>
    </div>
  );
}

function Steps({
  step,
  callbackUrl,
  hasApplication,
  mustConfirmChange,
  signInUrl,
  applicationsUrl,
  policiesUrl,
  banks,
}: StepsProps) {
  // Here, so that step 4 knows what step 3 just found.
  const application = useApplicationCheck(step);

  return (
    <>
      {/* Never keyed by step: the bar animates from one step to the next. */}
      <StepProgress step={step} count={SETUP_STEPS.length} />
      {step === 1 ? <AccountStep signInUrl={signInUrl} /> : null}
      {step === 2 ? (
        <RegisterStep
          callbackUrl={callbackUrl}
          applicationsUrl={applicationsUrl}
          policiesUrl={policiesUrl}
        />
      ) : null}
      {step === 3 ? (
        <FileStep
          application={application}
          callbackUrl={callbackUrl}
          applicationsUrl={applicationsUrl}
          hasApplication={hasApplication}
          mustConfirmChange={mustConfirmChange}
        />
      ) : null}
      {step === 4 ? (
        <LinkStep
          application={application}
          callbackUrl={callbackUrl}
          applicationsUrl={applicationsUrl}
          banks={banks}
        />
      ) : null}
    </>
  );
}
