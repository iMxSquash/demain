import { Scales, Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { PillLink } from "../../components/pill-link";
import { SkeletonBlock, SkeletonDataTable, SkeletonRegion } from "../../components/skeleton";
import { listAccounts } from "../../ledger/accounts";
import { listAllBalanceAssertions } from "../../ledger/balance-assertions";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";
import { saveBalanceAssertionForChosenAccountAction } from "../accounts/[id]/balances/actions";
import { AddAccount } from "../accounts/add-account";
import { AddBalance } from "./add-balance";
import { BalanceAssertionsHead, BalanceAssertionsTable } from "./balance-assertions-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("balances");
  return { title: t("allMetaTitle") };
}

// One read for the whole request: the title row and the list ask for it and get the same answer.
const readBalances = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request.
  await connection();
  return readBalancesFromDatabase();
});

async function readBalancesFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    assertions: listAllBalanceAssertions(db),
    activeAccounts: listAccounts(db),
  }));
}

// The sections show their heading at once and hold only the data in a `Suspense`, so a slow read
// never delays the rest of the page.
export default async function AllBalanceAssertionsPage() {
  const [t, common] = await Promise.all([getTranslations("balances"), getTranslations("common")]);

  return (
    <Page>
      <PageHeader
        title={t("allTitle")}
        back={<BackLink href="/">{common("backToHome")}</BackLink>}
        actions={
          <>
            <PillLink href="/balances/summary">{t("summaryLink")}</PillLink>
            <Suspense fallback={<SkeletonBlock className="h-11 w-48 rounded-pill" />}>
              <AddAction />
            </Suspense>
          </>
        }
      >
        <p className={INTRO_CLASS}>{t("allIntro")}</p>
      </PageHeader>

      <PageSection id="list-heading" heading={t("listHeading")} card>
        <Suspense fallback={<AssertionListLoading />}>
          <AssertionList />
        </Suspense>
      </PageSection>
    </Page>
  );
}

/** What can be added now. Without anything the list holds the only button: an account comes first. */
async function AddAction() {
  const { assertions, activeAccounts } = await readBalances();

  if (activeAccounts.length > 0) {
    return (
      <AddBalance
        variant="primary"
        action={saveBalanceAssertionForChosenAccountAction}
        accounts={activeAccounts}
      />
    );
  }
  return assertions.length === 0 ? null : <AddAccount variant="primary" />;
}

function AssertionListLoading() {
  const t = useTranslations("balances");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("allCaption")}
        regionLabel={t("regionLabel")}
        stacks
        head={<BalanceAssertionsHead showAccount />}
        columns={["start", "start", "end", "end", "start", "start", "end"]}
        rows={3}
      />
    </SkeletonRegion>
  );
}

async function AssertionList() {
  const [t, { assertions, activeAccounts }] = await Promise.all([
    getTranslations("balances"),
    readBalances(),
  ]);

  if (assertions.length === 0) {
    if (activeAccounts.length === 0) {
      return (
        <EmptyState icon={Wallet} action={<AddAccount />}>
          {t("allEmptyNoAccount")}
        </EmptyState>
      );
    }
    return (
      <EmptyState
        icon={Scales}
        action={
          <AddBalance
            action={saveBalanceAssertionForChosenAccountAction}
            accounts={activeAccounts}
          />
        }
      >
        {t("allEmpty")}
      </EmptyState>
    );
  }
  return <BalanceAssertionsTable assertions={assertions} caption={t("allCaption")} showAccount />;
}
