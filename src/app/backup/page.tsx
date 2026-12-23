import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { Notice } from "../../components/notice";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { requireSession } from "../auth/session";
import { DownloadForm } from "./download-form";
import { RestoreForm } from "./restore-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("backup");
  return { title: t("metaTitle") };
}

// The page shows no data, so nothing waits for the session: the check renders nothing in its own
// `Suspense` and still sends an anonymous visitor to the login page if the proxy ever let one through.
async function SessionCheck() {
  await requireSession();
  return null;
}

export default async function BackupPage() {
  const [t, common] = await Promise.all([getTranslations("backup"), getTranslations("common")]);

  return (
    <Page width="narrow">
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      <PageHeader title={t("title")} back={<BackLink href="/">{common("backToHome")}</BackLink>}>
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>

      <PageSection id="snapshot-heading" heading={t("snapshotHeading")} card>
        <p className={CARD_INTRO_CLASS}>{t("snapshotIntro")}</p>
        <DownloadForm
          endpoint="/backup/snapshot"
          passwordLabel={t("password")}
          passwordHint={t("passwordHint")}
          confirmationLabel={t("passwordConfirmation")}
          submitLabel={t("snapshotSubmit")}
          doneMessage={t("snapshotDone")}
        />
      </PageSection>

      <PageSection id="json-heading" heading={t("jsonHeading")} card>
        <p className={CARD_INTRO_CLASS}>{t("jsonIntro")}</p>
        <Notice>{t("jsonWarning")}</Notice>
        <DownloadForm
          endpoint="/backup/json"
          passwordLabel={t("jsonPassword")}
          passwordHint={t("passwordHint")}
          confirmationLabel={t("passwordConfirmation")}
          submitLabel={t("jsonSubmit")}
          doneMessage={t("jsonDone")}
          submitVariant="secondary"
          isPasswordOptional
        />
      </PageSection>

      <PageSection id="restore-heading" heading={t("restoreHeading")} card>
        <Notice>{t("restoreWarning")}</Notice>
        <RestoreForm />
      </PageSection>
    </Page>
  );
}
