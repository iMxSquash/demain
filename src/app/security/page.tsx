import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { isTotpEnabled } from "../../auth/owner";
import { generateTotpSecret, buildTotpUri } from "../../auth/totp";
import { buttonClass } from "../../components/button-class";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { SkeletonFields, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { withDatabase } from "../../storage/with-database";
import { AuthForm } from "../auth/auth-form";
import { requireSession } from "../auth/session";
import { disableTotpAction } from "./actions";
import { EnrollTotpForm } from "./enroll-totp-form";

const ISSUER = "Demain";
const ACCOUNT_LABEL = "owner";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth.securityPage");
  return { title: t("metaTitle") };
}

// The title and the heading show at once; what follows depends on whether two-factor is on, so it
// waits for the database.
export default async function SecurityPage() {
  const t = await getTranslations("auth.securityPage");

  return (
    <Page width="narrow">
      <PageHeader title={t("title")} />
      <PageSection id="totp-heading" heading={t("totpHeading")} card>
        <Suspense fallback={<TotpLoading />}>
          <Totp />
        </Suspense>
      </PageSection>
    </Page>
  );
}

// A line of state, a line of instructions and the fields of the form, the shape both states share.
function TotpLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")} className="flex max-w-md flex-col gap-5">
      <SkeletonLine width="1/2" />
      <SkeletonLine width="3/4" />
      <SkeletonFields count={2} />
    </SkeletonRegion>
  );
}

// Never cached: the secret is drawn fresh for each request and only for a signed-in owner.
async function Totp() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const t = await getTranslations("auth.securityPage");
  const isEnabled = withDatabase(isTotpEnabled);
  const secret = isEnabled ? null : generateTotpSecret();

  return secret ? (
    <EnrollTotpForm secret={secret}>
      <p>{t("totpOff")}</p>
      <p className={INTRO_CLASS}>{t("enrollIntro")}</p>
      <p>
        <a
          href={buildTotpUri(secret, ACCOUNT_LABEL, ISSUER)}
          className={`${buttonClass("link")} -ml-0.75 whitespace-normal!`}
        >
          {t("openInApp")}
        </a>
      </p>
      <p>
        {t("secretLabel")} <code className="font-mono wrap-anywhere">{secret}</code>
      </p>
    </EnrollTotpForm>
  ) : (
    <>
      <p>{t("totpOn")}</p>
      <h3 className="text-title">{t("disableHeading")}</h3>
      <p className={INTRO_CLASS}>{t("disableIntro")}</p>
      <AuthForm
        action={disableTotpAction}
        fields={[
          {
            name: "password",
            label: t("password"),
            type: "password",
            autoComplete: "current-password",
          },
        ]}
        submitLabel={t("disable")}
      />
    </>
  );
}
