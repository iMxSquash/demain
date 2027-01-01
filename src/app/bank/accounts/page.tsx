import { Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BackLink } from "../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { EmptyState } from "../../../components/data-display";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { bankNameOf } from "../../../domain/bank-registry";
import { formatCalendarDate } from "../../../i18n/dates";
import { listAccounts } from "../../../ledger/accounts";
import { listBankAccountsToLink } from "../../../ledger/bank-connections";
import { withDatabase } from "../../../storage/with-database";
import { AddAccount } from "../../accounts/add-account";
import { requireRequest } from "../../auth/require-request";
import { tagDataRead } from "../../data-cache";
import { FormLoading } from "../../form-loading";
import { nameBankAccount } from "../bank-account-name";
import { LinkForm } from "./link-form";
import { IGNORE_CHOICE } from "./link-form-data";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank.link");
  return { title: t("metaTitle") };
}

async function readAccountsToLink() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    bankAccounts: listBankAccountsToLink(db),
    currencies: listAccounts(db).map(({ currency }) => currency),
  }));
}

async function LinkSection() {
  await requireRequest();
  const [t, tAccounts, locale, { bankAccounts, currencies }] = await Promise.all([
    getTranslations("bank.link"),
    getTranslations("bank.accounts"),
    getLocale(),
    readAccountsToLink(),
  ]);
  if (bankAccounts.length === 0) redirect("/bank");
  if (currencies.length === 0) {
    return (
      <EmptyState icon={Wallet} action={<AddAccount />}>
        {t("noAccount")}
      </EmptyState>
    );
  }

  const banks = new Set(bankAccounts.map(({ bank }) => bankNameOf(bank)));
  const everyCurrency = new Set([
    ...currencies,
    ...bankAccounts.flatMap(({ currency }) => currency ?? []),
  ]);

  return (
    <>
      <p className={INTRO_CLASS}>
        {t("intro", { bank: new Intl.ListFormat(locale).format(banks) })}
      </p>
      <LinkForm
        fields={bankAccounts.map((account) => ({
          bankAccountId: account.id,
          ...nameBankAccount(tAccounts, account),
          digits: account.lastDigits,
          currency: everyCurrency.size > 1 ? account.currency : null,
          value: account.ignored ? IGNORE_CHOICE : String(account.accountId ?? ""),
          options: account.options.map(({ id, name, syncFrom }) => ({
            id,
            name,
            from: formatCalendarDate(syncFrom, locale),
          })),
        }))}
        isLinked={bankAccounts.every(({ isSaved }) => isSaved)}
      />
    </>
  );
}

export default async function BankAccountsPage() {
  const t = await getTranslations("bank.link");

  return (
    <Page width="narrow">
      <PageHeader title={t("title")} back={<BackLink href="/bank">{t("back")}</BackLink>} />
      <div className={`skeleton-card flex flex-col gap-5 ${SURFACE_CARD_CLASS}`}>
        <Suspense fallback={<FormLoading count={2} />}>
          <LinkSection />
        </Suspense>
      </div>
    </Page>
  );
}
