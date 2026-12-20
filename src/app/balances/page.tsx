import { Scales } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { PillLink } from "../../components/pill-link";
import { SkeletonDataTable, SkeletonFields, SkeletonRegion } from "../../components/skeleton";
import { todayIn } from "../../i18n/dates";
import { listAccounts } from "../../ledger/accounts";
import { listAllBalanceAssertions } from "../../ledger/balance-assertions";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";
import { saveBalanceAssertionForChosenAccountAction } from "../accounts/[id]/balances/actions";
import { BalanceAssertionForm } from "../accounts/[id]/balances/balance-assertion-form";
import { BalanceAssertionsHead, BalanceAssertionsTable } from "./balance-assertions-table";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("balances");
  return { title: t("allMetaTitle") };
}

// One read for the whole request: both sections ask for it and get the same answer.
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
        actions={<PillLink href="/balances/summary">{t("summaryLink")}</PillLink>}
      >
        <p className={INTRO_CLASS}>{t("allIntro")}</p>
      </PageHeader>

      <PageSection id="new-heading" heading={t("addHeading")} card>
        <Suspense fallback={<AssertionFormLoading />}>
          <NewAssertion />
        </Suspense>
      </PageSection>

      <PageSection id="list-heading" heading={t("listHeading")} card>
        <Suspense fallback={<AssertionListLoading />}>
          <AssertionList />
        </Suspense>
      </PageSection>
    </Page>
  );
}

function AssertionFormLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={4} />
    </SkeletonRegion>
  );
}

async function NewAssertion() {
  const [t, timeZone, { activeAccounts }] = await Promise.all([
    getTranslations("balances"),
    getTimeZone(),
    readBalances(),
  ]);

  if (activeAccounts.length === 0) {
    return (
      <p>
        <Link href="/accounts" className="underline">
          {t("accountsLink")}
        </Link>
      </p>
    );
  }
  return (
    <BalanceAssertionForm
      action={saveBalanceAssertionForChosenAccountAction}
      accounts={activeAccounts}
      initialValues={{
        accountId: "",
        date: todayIn(timeZone, new Date()),
        amount: "",
        side: "credit",
        note: "",
      }}
    />
  );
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
    // Without an active account the page shows no form to point at.
    if (activeAccounts.length === 0) {
      return <EmptyState icon={Scales}>{t("allEmptyNoAccount")}</EmptyState>;
    }
    return (
      <EmptyState icon={Scales} action={{ href: "#new-heading", label: t("emptyAction") }}>
        {t("allEmpty")}
      </EmptyState>
    );
  }
  return <BalanceAssertionsTable assertions={assertions} caption={t("allCaption")} showAccount />;
}
