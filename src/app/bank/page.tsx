import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { buttonClass } from "../../components/button-class";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { requireRequest } from "../auth/require-request";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank");
  return { title: t("metaTitle") };
}

// Sends an anonymous visitor the proxy let through to the login page while the page awaits nothing.
async function SessionCheck() {
  await requireRequest();
  return null;
}

export default async function BankPage() {
  const t = await getTranslations("bank");

  return (
    <Page width="narrow">
      <Suspense fallback={null}>
        <SessionCheck />
      </Suspense>
      <PageHeader title={t("title")} back={<BackLink href="/settings">{t("back")}</BackLink>} />

      <PageSection id="bank-start-heading" heading={t("start.heading")} card>
        <p className="max-w-[60ch]">{t("start.text")}</p>
        <Link href="/bank/setup" className={`self-start ${buttonClass("primary")}`}>
          {t("start.action")}
        </Link>
      </PageSection>
    </Page>
  );
}
