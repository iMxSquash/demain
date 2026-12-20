import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { SkeletonFields, SkeletonRegion } from "../../../components/skeleton";
import { listAccounts } from "../../../ledger/accounts";
import { withDatabase } from "../../../storage/with-database";
import { requireSession } from "../../auth/session";
import { tagDataRead } from "../../data-cache";
import { SummaryBalancesForm } from "./summary-balances-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("summaryBalances");
  return { title: t("metaTitle") };
}

export default async function SummaryBalancesPage() {
  const t = await getTranslations("summaryBalances");

  return (
    <Page>
      <PageHeader
        title={t("title")}
        back={<BackLink href="/balances">{t("backToBalances")}</BackLink>}
      >
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>
      {/* `data-card`: the tables of the preview sit straight in this card. */}
      <div data-card="" className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <Suspense fallback={<SummaryFormLoading />}>
          <SummaryForm />
        </Suspense>
      </div>
    </Page>
  );
}

function SummaryFormLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={3} />
    </SkeletonRegion>
  );
}

async function readActiveAccounts() {
  "use cache";
  tagDataRead();
  return withDatabase(listAccounts);
}

async function SummaryForm() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const t = await getTranslations("summaryBalances");
  const accounts = await readActiveAccounts();

  if (accounts.length === 0) return <p>{t("noAccount")}</p>;
  return <SummaryBalancesForm accounts={accounts.map(({ id, name }) => ({ id, name }))} />;
}
