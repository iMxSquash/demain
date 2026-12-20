import { ArrowsLeftRight } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { listAssignableCategories } from "../../domain/category";
import { todayIn } from "../../i18n/dates";
import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { getDefaultPaymentMode } from "../../ledger/default-payment-mode";
import { getLastUsedAccountId, listLabelSuggestions } from "../../ledger/transaction-suggestions";
import { withDatabase } from "../../storage/with-database";
import { buttonClass } from "../../components/button-class";
import { EmptyState } from "../../components/data-display";
import { addDays } from "../../components/date-picker-keyboard";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { PillLink } from "../../components/pill-link";
import {
  SkeletonBlock,
  SkeletonFields,
  SkeletonRegion,
  SkeletonRows,
} from "../../components/skeleton";
import { createTransactionAction, createTransferAction } from "./actions";
import { createCategoryAction } from "../categories/actions";
import { readUncategorizedCount } from "../categories/uncategorized-count";
import { AddTransactionForm } from "./add-transaction-form";
import { addTransactionDefaults } from "./add-transaction-defaults";
import { ADD_CARD_CLASS } from "./add-transaction-layout";
import { TransactionList } from "./transaction-list";
import { readTransactionPage } from "./transaction-list-data";
import styles from "./transaction-list.module.css";
import { parseShownCount, TRANSACTION_BATCH } from "./transaction-list-view";
import { TransactionRows } from "./transaction-rows";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("transactions");
  return { title: t("metaTitle") };
}

// One read for the whole request: every section below asks for it and gets the same answer.
const readTransactions = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readTransactionsFromDatabase();
});

async function readTransactionsFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const accounts = listAccounts(db, { includeArchived: true });
    const openAccountIds = accounts
      .filter((account) => !account.archived)
      .map((account) => account.id);
    return {
      accounts,
      categories: listCategories(db, { includeArchived: true }),
      labelSuggestions: listLabelSuggestions(db, openAccountIds),
      lastAccountId: getLastUsedAccountId(db),
      defaultPaymentMode: getDefaultPaymentMode(db),
    };
  });
}

const LIST_HEADING_ID = "list-heading";
const YESTERDAY_OFFSET_DAYS = -1;

type SearchParams = PageProps<"/transactions">["searchParams"];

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

      <Suspense fallback={<TransactionFormsLoading />}>
        <TransactionForms />
      </Suspense>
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
    readTransactions(),
    readShownTransactions(searchParams),
  ]);

  if (page.rows.length === 0) {
    return (
      <EmptyState
        icon={ArrowsLeftRight}
        action={
          accounts.every((account) => account.archived)
            ? undefined
            : { href: "#new-heading", label: t("emptyAction") }
        }
      >
        {t("empty")}
      </EmptyState>
    );
  }
  return <TransactionList initial={page} today={today} headingId={LIST_HEADING_ID} />;
}

function TransactionFormsLoading() {
  const t = useTranslations("transactions");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("forms")}>
      <section aria-labelledby="new-heading" className={`flex flex-col gap-6 ${ADD_CARD_CLASS}`}>
        <h2 id="new-heading" className="text-title font-medium">
          {t("addHeading")}
        </h2>
        <SkeletonFields count={5} />
      </section>
    </SkeletonRegion>
  );
}

async function TransactionForms() {
  const [
    t,
    timeZone,
    { accounts, categories, labelSuggestions, lastAccountId, defaultPaymentMode },
  ] = await Promise.all([getTranslations("transactions"), getTimeZone(), readTransactions()]);
  const active = accounts.filter((account) => !account.archived);
  const today = todayIn(timeZone, new Date());

  if (active.length === 0) {
    return (
      <p>
        {t.rich("needAccountBefore", {
          link: (chunks) => (
            <Link href="/accounts" className="underline">
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  }

  return (
    <AddTransactionForm
      action={createTransactionAction}
      transferAction={createTransferAction}
      categoryAction={createCategoryAction}
      initialValues={addTransactionDefaults({
        today,
        accountIds: active.map((account) => account.id),
        lastAccountId,
        defaultPaymentMode,
      })}
      accounts={active}
      categories={listAssignableCategories(categories)}
      labelSuggestions={labelSuggestions}
      today={today}
      yesterday={addDays(today, YESTERDAY_OFFSET_DAYS)}
    />
  );
}
