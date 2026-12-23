import { useTranslations } from "next-intl";
import { getTimeZone, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { cache } from "react";

import { listAssignableCategories } from "../../domain/category";
import { todayIn } from "../../i18n/dates";
import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { getDefaultPaymentMode } from "../../ledger/default-payment-mode";
import { getLastUsedAccountId, listLabelSuggestions } from "../../ledger/transaction-suggestions";
import { withDatabase } from "../../storage/with-database";
import { addDays } from "../../components/date-picker-keyboard";
import { SkeletonFields, SkeletonRegion } from "../../components/skeleton";
import { createQuietAccountAction } from "../accounts/actions";
import { NewAccount } from "../accounts/add-account";
import { requireSession } from "../auth/session";
import { createQuietCategoryAction } from "../categories/actions";
import { tagDataRead } from "../data-cache";
import { AccountFirst } from "./account-first";
import { createTransactionAction, createTransferAction } from "./actions";
import { AddTransactionForm } from "./add-transaction-form";
import { addTransactionDefaults } from "./add-transaction-defaults";

// One read for the whole request: the list and the add form ask for it and get the same answer.
export const readAddTransactionData = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readFromDatabase();
});

async function readFromDatabase() {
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

const YESTERDAY_OFFSET_DAYS = -1;

/** The fields of the form while its data loads. */
export function AddTransactionLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("forms")}>
      <SkeletonFields count={5} />
    </SkeletonRegion>
  );
}

/**
 * The add-transaction form with its data, for the page `/transactions/new` and for the dialog that
 * intercepts it (DESIGN.md section 27, "Opening the flow from the top bar").
 */
export async function AddTransactionEntry() {
  const [
    t,
    accountText,
    timeZone,
    { accounts, categories, labelSuggestions, lastAccountId, defaultPaymentMode },
  ] = await Promise.all([
    getTranslations("transactions"),
    getTranslations("accounts"),
    getTimeZone(),
    readAddTransactionData(),
  ]);
  const active = accounts.filter((account) => !account.archived);
  const today = todayIn(timeZone, new Date());

  if (active.length === 0) {
    return (
      <AccountFirst message={t("needAccountBefore")} addLabel={accountText("addHeading")}>
        <NewAccount action={createQuietAccountAction} />
      </AccountFirst>
    );
  }

  return (
    <AddTransactionForm
      action={createTransactionAction}
      transferAction={createTransferAction}
      categoryAction={createQuietCategoryAction}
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
