import { Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense } from "react";

import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { AddAccount } from "../accounts/add-account";
import { requireSession } from "../auth/session";
import { readImportContext } from "./import-context";
import { ImportForm } from "./import-form";
import { defaultImportAccountId } from "./import-form-data";
import { RecentImports } from "./recent-imports";
import { FormLoading } from "../form-loading";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("imports");
  return { title: t("metaTitle") };
}

export default async function ImportsPage() {
  const t = await getTranslations("imports");

  return (
    <Page>
      <PageHeader title={t("title")}>
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>
      {/* `data-card`: the table of the first rows sits straight in this card. */}
      <div data-card="" className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <Suspense fallback={<FormLoading count={2} />}>
          <ImportSection />
        </Suspense>
      </div>
      {/* Nothing is drawn for it while it loads: there is none before the first import. */}
      <Suspense fallback={null}>
        <RecentSection />
      </Suspense>
    </Page>
  );
}

async function ImportSection() {
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const t = await getTranslations("imports");
  const {
    view,
    assertionSnapshot,
    enteredPayments,
    transferCandidates,
    emptyAccounts,
    accountsWithImports,
    knownAccounts,
    recentImports,
  } = await readImportContext();

  if (view.accounts.length === 0) {
    return (
      <EmptyState icon={Wallet} action={<AddAccount />}>
        {t("noAccount")}
      </EmptyState>
    );
  }
  return (
    <ImportForm
      {...view}
      assertionSnapshot={assertionSnapshot}
      enteredPayments={enteredPayments}
      transferCandidates={transferCandidates}
      emptyAccounts={emptyAccounts}
      accountsWithImports={accountsWithImports}
      knownAccounts={knownAccounts}
      defaultAccountId={defaultImportAccountId(view.accounts, recentImports[0]?.accountId)}
    />
  );
}

async function RecentSection() {
  await requireSession();
  await connection();
  const { recentImports } = await readImportContext();
  return <RecentImports imports={recentImports} />;
}
