import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BackLink } from "../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { SUPPORTED_BANKS } from "../../../domain/bank-registry";
import { hasBankConnection } from "../../../ledger/bank-connections";
import {
  ENABLE_BANKING_CONTROL_PANEL_URL,
  ENABLE_BANKING_SIGN_IN_URL,
} from "../../../ledger/enable-banking";
import { hasBankCredentials } from "../../../storage/bank-credentials";
import { parseEnv } from "../../../storage/env";
import { withDatabase } from "../../../storage/with-database";
import { requireRequest } from "../../auth/require-request";
import { tagDataRead } from "../../data-cache";
import { FormLoading } from "../../form-loading";
import { sourceFileUrl } from "../../source-file-url";
import { readCallbackAddress } from "../public-address";
import { SetupAssistant } from "./setup-assistant";
import { readSetupStep } from "./setup-steps";

interface SetupPageProps {
  searchParams: Promise<{ step?: string | string[] }>;
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank.setup");
  return { title: t("metaTitle") };
}

async function readHasBankConnection() {
  "use cache";
  tagDataRead();
  return withDatabase(hasBankConnection);
}

async function Setup({ searchParams }: SetupPageProps) {
  // Before the environment is read: a build has none.
  await requireRequest();
  const [locale, params, address] = await Promise.all([
    getLocale(),
    searchParams,
    readCallbackAddress(),
  ]);

  if (address.kind === "blocked") {
    return <SetupAssistant blockedHelpUrl={sourceFileUrl("docs/INSTALLATION.md#reverse-proxy")} />;
  }

  const hasApplication = hasBankCredentials(parseEnv(process.env).DEMAIN_DATA_DIR);
  const hasConnection = await readHasBankConnection();

  return (
    <SetupAssistant
      step={readSetupStep(params.step, hasApplication)}
      callbackUrl={address.url}
      hasApplication={hasApplication}
      mustConfirmChange={hasConnection && hasApplication}
      signInUrl={ENABLE_BANKING_SIGN_IN_URL}
      applicationsUrl={ENABLE_BANKING_CONTROL_PANEL_URL}
      policiesUrl={sourceFileUrl("docs/BANK-SYNC.md")}
      banks={new Intl.ListFormat(locale).format(SUPPORTED_BANKS.map(({ name }) => name))}
    />
  );
}

export default async function SetupPage({ searchParams }: SetupPageProps) {
  const t = await getTranslations("bank.setup");

  return (
    <Page width="narrow">
      <PageHeader title={t("title")} back={<BackLink href="/bank">{t("back")}</BackLink>}>
        <p className={INTRO_CLASS}>{t("duration")}</p>
      </PageHeader>
      <Suspense
        fallback={
          <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
            <FormLoading count={1} />
          </div>
        }
      >
        <Setup searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}
