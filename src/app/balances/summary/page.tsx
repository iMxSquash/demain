import { Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { EmptyState } from "../../../components/data-display";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { listAccounts } from "../../../ledger/accounts";
import { withDatabase } from "../../../storage/with-database";
import { AddAccount } from "../../accounts/add-account";
import { requireSession } from "../../auth/session";
import { tagDataRead } from "../../data-cache";
import { SummaryBalancesForm } from "./summary-balances-form";
import { FormLoading } from "../../form-loading";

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
        <Suspense fallback={<FormLoading count={3} />}>
          <SummaryForm />
        </Suspense>
      </div>
    </Page>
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

  if (accounts.length === 0) {
    return (
      <EmptyState icon={Wallet} action={<AddAccount />}>
        {t("noAccount")}
      </EmptyState>
    );
  }
  return <SummaryBalancesForm accounts={accounts.map(({ id, name }) => ({ id, name }))} />;
}
