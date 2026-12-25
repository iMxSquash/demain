import type { Metadata } from "next";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { FocusKeeper } from "../../components/focus-keeper";
import { Notice } from "../../components/notice";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { beforeRestoreCopyDate } from "../../export/data-copies";
import { formatCalendarDate, todayIn } from "../../i18n/dates";
import { parseEnv } from "../../storage/env";
import { requireSession } from "../auth/session";
import { ConfirmActionButton } from "../confirm-action-button";
import { deleteBeforeRestoreCopyAction } from "./actions";
import { DownloadForm } from "./download-form";
import { RestoreForm } from "./restore-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("backup");
  return { title: t("metaTitle") };
}

const RESTORE_HEADING_ID = "restore-heading";
const COPY_HEADING_ID = "copy-heading";

// The only part of the page that waits for the session, in its own `Suspense`. It also sends an
// anonymous visitor to the login page if the proxy ever let one through.
async function BeforeRestoreCopy() {
  await requireSession();
  const madeAt = beforeRestoreCopyDate(parseEnv(process.env).DEMAIN_DATA_DIR);
  const [t, locale, timeZone] = await Promise.all([
    getTranslations("backup"),
    getLocale(),
    getTimeZone(),
  ]);

  // The keeper stays without a copy: it moves the focus when the section leaves with its button.
  return (
    <FocusKeeper ids={madeAt ? [COPY_HEADING_ID] : []} headingId={RESTORE_HEADING_ID}>
      {madeAt ? (
        <PageSection id={COPY_HEADING_ID} heading={t("copyHeading")} card>
          <p className={CARD_INTRO_CLASS}>
            {t("copyIntro", { date: formatCalendarDate(todayIn(timeZone, madeAt), locale) })}
          </p>
          <ConfirmActionButton
            action={deleteBeforeRestoreCopyAction}
            label={t("copyDelete")}
            subject={t("copyDeleteSubject")}
            title={t("copyDeleteTitle")}
            message={t("copyDeleteMessage")}
            confirmLabel={t("copyDeleteConfirm")}
            variant="secondary"
            className="self-start"
          />
        </PageSection>
      ) : null}
    </FocusKeeper>
  );
}

export default async function BackupPage() {
  const [t, common] = await Promise.all([getTranslations("backup"), getTranslations("common")]);

  return (
    <Page width="narrow">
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

      <PageSection id={RESTORE_HEADING_ID} heading={t("restoreHeading")} card takesFocus>
        <Notice>{t("restoreWarning")}</Notice>
        <RestoreForm />
      </PageSection>

      <Suspense fallback={null}>
        <BeforeRestoreCopy />
      </Suspense>
    </Page>
  );
}
