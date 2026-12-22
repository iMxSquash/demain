import { Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { SkeletonFields, SkeletonRegion } from "../../components/skeleton";
import { requireSession } from "../auth/session";
import { readImportContext } from "./import-context";
import { ImportForm } from "./import-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports");
  return { title: t("metaTitle") };
}

export default async function ImportsPage() {
  const [t, common] = await Promise.all([getTranslations("imports"), getTranslations("common")]);

  return (
    <Page>
      <PageHeader title={t("title")} back={<BackLink href="/">{common("backToHome")}</BackLink>}>
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>
      {/* `data-card`: the table of the first rows sits straight in this card. */}
      <div data-card="" className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <Suspense fallback={<ImportFormLoading />}>
          <ImportSection />
        </Suspense>
      </div>
    </Page>
  );
}

function ImportFormLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={2} />
    </SkeletonRegion>
  );
}

async function ImportSection() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const t = await getTranslations("imports");
  const { view, assertionSnapshot, enteredPayments } = await readImportContext();

  if (view.accounts.length === 0) {
    return <EmptyState icon={Wallet}>{t("noAccount")}</EmptyState>;
  }
  return (
    <ImportForm {...view} assertionSnapshot={assertionSnapshot} enteredPayments={enteredPayments} />
  );
}
