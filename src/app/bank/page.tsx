import { Bank } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { buttonClass, WRAPPING_LINK_CLASS } from "../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import { Notice } from "../../components/notice";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { TwoLines } from "../../components/two-lines";
import { findSupportedBank } from "../../domain/bank-registry";
import { formatCalendarDate, todayIn } from "../../i18n/dates";
import { listAccounts } from "../../ledger/accounts";
import { type BankConnectionView, listBankConnections } from "../../ledger/bank-connections";
import { withDatabase } from "../../storage/with-database";
import { requireRequest } from "../auth/require-request";
import { tagDataRead } from "../data-cache";
import { FormLoading } from "../form-loading";
import { readApplicationState } from "./bank-source";
import { setupStepPath } from "./setup/setup-steps";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("bank");
  return { title: t("metaTitle") };
}

async function readConnections() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    connections: listBankConnections(db),
    accountNames: new Map(
      listAccounts(db, { includeArchived: true }).map(({ id, name }) => [id, name]),
    ),
  }));
}

async function BankState() {
  // Before the environment is read: a build has none.
  await requireRequest();
  const application = readApplicationState();
  const { connections, accountNames } = await readConnections();

  if (application === "missing" && connections.length === 0) return <NotSetUp />;
  if (application !== "ready") return <ToSetUpAgain />;
  return (
    <>
      {connections.length === 0 ? (
        <NoBank />
      ) : (
        connections.map((connection) => (
          <Connection key={connection.id} connection={connection} accountNames={accountNames} />
        ))
      )}
      <ChangeApplicationLink />
    </>
  );
}

async function NotSetUp() {
  const t = await getTranslations("bank.start");

  return (
    <PageSection id="bank-start-heading" heading={t("heading")} card>
      <p className="max-w-[60ch]">{t("text")}</p>
      <Link href="/bank/setup" className={`self-start ${buttonClass("primary")}`}>
        {t("action")}
      </Link>
    </PageSection>
  );
}

async function ToSetUpAgain() {
  const t = await getTranslations("bank");

  return (
    <div className={`flex flex-col gap-5 ${SURFACE_CARD_CLASS}`}>
      <Notice tone="error">{t("setupAgain")}</Notice>
      <Link href={setupStepPath(3)} className={`self-start ${buttonClass("primary")}`}>
        {t("setup.link.giveFile")}
      </Link>
    </div>
  );
}

async function NoBank() {
  const t = await getTranslations("bank");

  return (
    <div className={SURFACE_CARD_CLASS}>
      <EmptyState
        icon={Bank}
        action={
          <Link href="/bank/connect" className={buttonClass("primary")}>
            {t("connect")}
          </Link>
        }
      >
        {t("empty")}
      </EmptyState>
    </div>
  );
}

async function ChangeApplicationLink() {
  const t = await getTranslations("bank");

  return (
    <Link href={setupStepPath(3)} className={`self-start ${WRAPPING_LINK_CLASS}`}>
      {t("changeApplication")}
    </Link>
  );
}

async function Connection({
  connection: { id, bank, validUntil, accounts },
  accountNames,
}: {
  connection: BankConnectionView;
  accountNames: ReadonlyMap<number, string>;
}) {
  const [t, locale, timeZone] = await Promise.all([
    getTranslations("bank"),
    getLocale(),
    getTimeZone(),
  ]);

  function destinationOf({ accountId, ignored, isShared }: (typeof accounts)[number]): string {
    if (!isShared) return t("accounts.notShared");
    if (ignored) return t("accounts.ignored");
    const account = accountId === null ? undefined : accountNames.get(accountId);
    return account === undefined ? t("accounts.toChoose") : t("accounts.linked", { account });
  }

  function nameOf({ label, lastDigits }: (typeof accounts)[number]): string {
    const name = label ?? t("accounts.unnamed");
    return lastDigits === null ? name : t("accounts.numbered", { name, digits: lastDigits });
  }

  return (
    <PageSection id={`bank-${id}-heading`} heading={findSupportedBank(bank)?.name ?? bank} card>
      <p className={CARD_INTRO_CLASS}>
        {t("connectedUntil", {
          date: formatCalendarDate(todayIn(timeZone, new Date(validUntil)), locale),
        })}
      </p>
      <ul className="divide-y divide-divider">
        {accounts.map((account) => (
          <li key={account.id} className="flex min-h-16 items-center py-2.5">
            <TwoLines
              title={nameOf(account)}
              facts={[account.currency, destinationOf(account)].filter(Boolean).join(" · ")}
            />
          </li>
        ))}
      </ul>
      {accounts.some(({ isShared }) => isShared) ? (
        <Link href="/bank/accounts" className={`self-start ${WRAPPING_LINK_CLASS}`}>
          {t("link.change")}
        </Link>
      ) : null}
    </PageSection>
  );
}

export default async function BankPage() {
  const t = await getTranslations("bank");

  return (
    <Page width="narrow">
      <PageHeader title={t("title")} back={<BackLink href="/settings">{t("back")}</BackLink>} />
      <Suspense
        fallback={
          <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
            <FormLoading count={1} />
          </div>
        }
      >
        <BankState />
      </Suspense>
    </Page>
  );
}
