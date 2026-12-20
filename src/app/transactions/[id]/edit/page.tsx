import { Trash } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { BackLink } from "../../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Icon } from "../../../../components/icon";
import { Page } from "../../../../components/page";
import { PageHeader, PageHeaderSkeleton } from "../../../../components/page-header";
import { PageSection } from "../../../../components/page-section";
import { SkeletonFields, SkeletonRegion } from "../../../../components/skeleton";
import { formatDisplayAmount, formatEditableAmount } from "../../../../domain/money";
import { formatCalendarDate, todayIn } from "../../../../i18n/dates";
import { getAccount, listAccounts } from "../../../../ledger/accounts";
import { listCategories } from "../../../../ledger/categories";
import { listLinkCandidates } from "../../../../ledger/planned-matching";
import { getPlannedItem } from "../../../../ledger/planned-items";
import {
  getTransaction,
  TransactionNotFoundError,
  type Transaction,
} from "../../../../ledger/transactions";
import { withDatabase } from "../../../../storage/with-database";
import {
  deleteTransactionAndLeaveAction,
  linkOccurrenceAction,
  unlinkOccurrenceAction,
  updateTransactionAction,
} from "../../actions";
import { occurrenceKey, PLANNED_LINK_HEADING_ID } from "../../planned-link-data";
import { PlannedLinkForm, UnlinkForm } from "../../planned-link-form";
import { TransactionForm } from "../../transaction-form";
import { ConfirmActionButton } from "../../../confirm-action-button";
import { requireSession } from "../../../auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("transactions");
  return { title: t("editMetaTitle") };
}

// The back link shows at once; the title holds the label of the transaction, so it waits for the
// database with the form.
export default function EditTransactionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page width="narrow">
      <Suspense fallback={<EditTransactionLoading />}>
        <EditTransaction params={params} />
      </Suspense>
    </Page>
  );
}

function BackToTransactions() {
  const t = useTranslations("transactions");

  return <BackLink href="/transactions">{t("backToTransactions")}</BackLink>;
}

function EditTransactionLoading() {
  const loading = useTranslations("loading");

  return (
    <>
      <PageHeaderSkeleton back={<BackToTransactions />} />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <SkeletonRegion label={loading("form")}>
          <SkeletonFields count={8} />
        </SkeletonRegion>
      </div>
    </>
  );
}

async function EditTransaction({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, common] = await Promise.all([
    getTranslations("transactions"),
    getTranslations("common"),
  ]);

  let transaction;
  let account;
  let accounts;
  let categories;
  try {
    ({ transaction, account, accounts, categories } = withDatabase((db) => {
      const found = getTransaction(db, id);
      return {
        transaction: found,
        account: getAccount(db, found.accountId),
        accounts: listAccounts(db),
        categories: listCategories(db, { includeArchived: true }),
      };
    }));
  } catch (error) {
    if (error instanceof TransactionNotFoundError) notFound();
    throw error;
  }
  // A transfer is deleted and entered again, never edited leg by leg, and an
  // archived account keeps its history untouched (DOMAIN, archiving an account).
  if (transaction.kind === "transfer" || account.archived) notFound();

  return (
    <>
      <PageHeader
        title={t("editTitle", { label: transaction.label })}
        back={<BackToTransactions />}
        iconAction={
          <ConfirmActionButton
            action={deleteTransactionAndLeaveAction.bind(null, transaction.id)}
            label={t("delete")}
            icon={<Icon icon={Trash} />}
            subject={transaction.label}
            title={t("deleteTitle", { label: transaction.label })}
            message={t("deleteMessage")}
            confirmLabel={t("deleteConfirm")}
          />
        }
      />
      <div className={SURFACE_CARD_CLASS}>
        <TransactionForm
          action={updateTransactionAction.bind(null, transaction.id)}
          initialValues={{
            accountId: String(transaction.accountId),
            date: transaction.date,
            kind: transaction.kind,
            amount: formatEditableAmount(Math.abs(transaction.amount), account.currency),
            label: transaction.label,
            description: transaction.description ?? "",
            paymentMode: transaction.paymentMode ?? "",
            categoryId: transaction.categoryId === null ? "" : String(transaction.categoryId),
          }}
          accounts={accounts}
          // An archived category the transaction already has stays selectable,
          // otherwise saving would silently clear it.
          categories={categories.filter(
            (category) => !category.archived || category.id === transaction.categoryId,
          )}
          submitLabel={common("saveChanges")}
        />
      </div>
      <PlannedLinkSection transaction={transaction} currency={account.currency} />
    </>
  );
}

function PlannedLinkLayout({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <PageSection id={PLANNED_LINK_HEADING_ID} heading={heading} takesFocus card>
      {children}
    </PageSection>
  );
}

/** Shows the occurrence the transaction settles, or lets the owner choose one to link it to. */
async function PlannedLinkSection({
  transaction,
  currency,
}: {
  transaction: Transaction;
  currency: string;
}) {
  const [t, locale, timeZone] = await Promise.all([
    getTranslations("transactions.plannedLink"),
    getLocale(),
    getTimeZone(),
  ]);
  const heading = t("heading");

  const { plannedItemId, occurrenceDate } = transaction;
  // The item and the nominal date are written together, so a linked transaction has both.
  if (plannedItemId !== null && occurrenceDate !== null) {
    const { name } = withDatabase((db) => getPlannedItem(db, plannedItemId));
    return (
      <PlannedLinkLayout heading={heading}>
        <p className="text-text-muted">
          {t("linked", { name, date: formatCalendarDate(occurrenceDate, locale) })}
        </p>
        <UnlinkForm action={unlinkOccurrenceAction.bind(null, transaction.id)} />
      </PlannedLinkLayout>
    );
  }

  const candidates = withDatabase((db) =>
    listLinkCandidates(db, transaction.id, todayIn(timeZone, new Date())),
  );
  if (candidates.length === 0) {
    return (
      <PlannedLinkLayout heading={heading}>
        <p className="text-text-muted">{t("none")}</p>
      </PlannedLinkLayout>
    );
  }
  return (
    <PlannedLinkLayout heading={heading}>
      <PlannedLinkForm
        action={linkOccurrenceAction.bind(null, transaction.id)}
        options={candidates.map((candidate) => ({
          key: occurrenceKey(candidate.pair.plannedItemId, candidate.nominalDate),
          text: t("option", {
            name: candidate.plannedItemName,
            date: formatCalendarDate(candidate.date, locale),
            amount: formatDisplayAmount(candidate.amount, currency, locale),
            status: t(`status.${candidate.status}`),
          }),
        }))}
      />
    </PlannedLinkLayout>
  );
}
