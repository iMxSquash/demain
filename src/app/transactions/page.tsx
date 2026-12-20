import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTimeZone, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { todayIn } from "../../i18n/dates";
import { buttonClass } from "../../components/button-class";
import { EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { PillLink } from "../../components/pill-link";
import { SkeletonBlock, SkeletonRegion, SkeletonRows } from "../../components/skeleton";
import { readUncategorizedCount } from "../categories/uncategorized-count";
import { readAddTransactionData } from "./add-transaction-entry";
import { ADD_TRANSACTION_PATH } from "./add-transaction-layout";
import { TransactionList } from "./transaction-list";
import { readTransactionPage } from "./transaction-list-data";
import styles from "./transaction-list.module.css";
import { parseShownCount, TRANSACTION_BATCH } from "./transaction-list-view";
import { TransactionRows } from "./transaction-rows";
import { requireSession } from "../auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("transactions");
  return { title: t("metaTitle") };
}

const LIST_HEADING_ID = "list-heading";

type SearchParams = Promise<{ count?: string | string[] }>;

// The sections below show their heading at once and hold only the data in a `Suspense`, so a slow
// read never delays the rest of the page.
export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const [t, requestHeaders] = await Promise.all([getTranslations("transactions"), headers()]);
  // Only the load of a document waits for the rows below: a navigation keeps its instant shell.
  const isDocument = requestHeaders.get("accept")?.includes("text/html") ?? false;

  return (
    <Page width="wide">
      <PageHeader
        title={t("title")}
        actions={
          <Suspense fallback={<SkeletonBlock className="h-11 w-40 rounded-pill" />}>
            <QueueLink />
          </Suspense>
        }
      />

      <PageSection id={LIST_HEADING_ID} heading={t("listHeading")} takesFocus card>
        <Suspense
          fallback={
            <>
              <TransactionListLoading />
              {isDocument ? <TransactionListWithoutScript searchParams={searchParams} /> : null}
            </>
          }
        >
          <TransactionListSection searchParams={searchParams} />
        </Suspense>
      </PageSection>
    </Page>
  );
}

async function QueueLink() {
  await requireSession();
  await connection();
  const [t, count] = await Promise.all([
    getTranslations("transactions.list"),
    readUncategorizedCount(),
  ]);

  return (
    <PillLink href="/categories">
      {count === 0 ? (
        t("queueLinkDone")
      ) : (
        <>
          <span aria-hidden="true">{t("queueLink", { count })}</span>
          <span className="sr-only">{t("queueLinkName", { count })}</span>
        </>
      )}
    </PillLink>
  );
}

function TransactionListLoading() {
  const loading = useTranslations("loading");

  return (
    <div className={styles.loading}>
      <SkeletonRegion label={loading("list")}>
        <SkeletonRows
          columns={3}
          rows={5}
          rowClassName="min-h-16 border-b border-divider last:border-b-0"
        />
      </SkeletonRegion>
    </div>
  );
}

/** The rows the address asks for. */
async function readShownTransactions(searchParams: SearchParams) {
  await connection();
  const [timeZone, { count }] = await Promise.all([getTimeZone(), searchParams]);
  const shown = parseShownCount(count);
  return {
    page: await readTransactionPage(null, shown),
    shown,
    today: todayIn(timeZone, new Date()),
  };
}

/**
 * The list of a browser without JavaScript. Only a script replaces the fallback of a `Suspense`, so
 * the rows and the link to the next ones have to be in it.
 */
async function TransactionListWithoutScript({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  const [t, { page, shown, today }] = await Promise.all([
    getTranslations("transactions"),
    readShownTransactions(searchParams),
  ]);

  return (
    <noscript>
      {page.rows.length === 0 ? t("empty") : <TransactionRows rows={page.rows} today={today} />}
      {page.hasMore ? (
        <a href={`?count=${shown + TRANSACTION_BATCH}`} className={buttonClass("secondary")}>
          {t("list.showMore")}
        </a>
      ) : null}
    </noscript>
  );
}

async function TransactionListSection({ searchParams }: { searchParams: SearchParams }) {
  const [t, { accounts }, { page, today }] = await Promise.all([
    getTranslations("transactions"),
    readAddTransactionData(),
    readShownTransactions(searchParams),
  ]);

  if (page.rows.length === 0) {
    return (
      <EmptyState
        icon={ArrowsLeftRight}
        action={
          accounts.every((account) => account.archived)
            ? undefined
            : { href: ADD_TRANSACTION_PATH, label: t("emptyAction") }
        }
      >
        {t("empty")}
      </EmptyState>
    );
  }
  return <TransactionList initial={page} today={today} headingId={LIST_HEADING_ID} />;
}
