import { Archive, PencilSimple, Plus, Scales, Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import type { AccountKind } from "../../domain/account";
import { formatDisplayAmount } from "../../domain/money";
import type { SavingsFill } from "../../domain/month-figures";
import { overflowTargetsOf } from "../../domain/overflow";
import { listAccounts, listOverflowAccounts, type Account } from "../../ledger/accounts";
import { withDatabase } from "../../storage/with-database";
import { Amount } from "../../components/amount";
import { buttonClass } from "../../components/button-class";
import { DataTable, EmptyState } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { RowActionLink, RowActions } from "../../components/row-actions";
import { SkeletonDataTable, SkeletonFields, SkeletonRegion } from "../../components/skeleton";
import { ConfirmActionButton } from "../confirm-action-button";
import { FillMeter, formatAccountDetail } from "../home/account-list";
import { readRequestDay } from "../home/request-day";
import { savingsDetail } from "../home/view";
import { readMonthOverview } from "../month-figures-data";
import { AccountForm } from "./account-form";
import { archiveAccountAction, createAccountAction } from "./actions";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accounts");
  return { title: t("metaTitle") };
}

const NEW_ACCOUNT_DEFAULTS = {
  name: "",
  kind: "checking",
  currency: "EUR",
  openingDate: "",
  openingBalance: "0",
  openingBalanceSide: "credit",
  depositCeiling: "",
  overflowAccountId: "",
};

// One read for the whole request: every section below asks for it and gets the same answer.
const readAccounts = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readAccountsFromDatabase();
});

async function readAccountsFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    all: listAccounts(db, { includeArchived: true }),
    balances: new Map(listOverflowAccounts(db).map((account) => [account.id, account.balance])),
  }));
}

// The sections show their heading at once and hold only the data in a `Suspense`, so a slow read
// never delays the rest of the page.
export default async function AccountsPage() {
  const t = await getTranslations("accounts");

  return (
    <Page>
      <PageHeader
        title={t("title")}
        actions={
          <>
            <Link href="/balances" className={buttonClass("secondary")}>
              <Icon icon={Scales} />
              {t("balances")}
            </Link>
            <Link href="#new-heading" className={buttonClass("primary")}>
              <Icon icon={Plus} />
              {t("addHeading")}
            </Link>
          </>
        }
      />

      <PageSection id="active-heading" heading={t("activeHeading")} card>
        <Suspense fallback={<ActiveAccountsLoading />}>
          <ActiveAccounts />
        </Suspense>
      </PageSection>

      <PageSection id="new-heading" heading={t("addHeading")} card>
        <Suspense fallback={<NewAccountLoading />}>
          <NewAccount />
        </Suspense>
      </PageSection>

      {/* Nothing is drawn for it while it loads: most of the time there is no archived account. */}
      <Suspense fallback={null}>
        <ArchivedAccounts />
      </Suspense>
    </Page>
  );
}

// The same `thead` for the loaded tables and for the skeleton.
function AccountsHead() {
  const t = useTranslations("accounts");
  const common = useTranslations("common");

  return (
    <thead>
      <tr role="row">
        <th role="columnheader" scope="col">
          {t("columns.name")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.openingBalance")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.balance")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.depositCeiling")}
        </th>
        <th role="columnheader" scope="col">
          {t("columns.overflowAccount")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {common("actions")}
        </th>
      </tr>
    </thead>
  );
}

function ActiveAccountsLoading() {
  const t = useTranslations("accounts");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("activeCaption")}
        stacks
        head={<AccountsHead />}
        columns={["start", "end", "end", "end", "start", "end"]}
        rows={3}
      />
    </SkeletonRegion>
  );
}

async function ActiveAccounts() {
  const { today } = await readRequestDay();
  const [t, { all, balances }, overview] = await Promise.all([
    getTranslations("accounts"),
    readAccounts(),
    readMonthOverview(today),
  ]);
  const active = all.filter((account) => !account.archived);

  if (active.length === 0) {
    return (
      <EmptyState icon={Wallet} action={{ href: "#new-heading", label: t("emptyAction") }}>
        {t("empty")}
      </EmptyState>
    );
  }
  return (
    <AccountTable
      caption={t("activeCaption")}
      accounts={active}
      allAccounts={all}
      balances={balances}
      fills={new Map(overview.savingsFill.map(({ accountId, fill }) => [accountId, fill]))}
    />
  );
}

function NewAccountLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={7} />
    </SkeletonRegion>
  );
}

async function NewAccount() {
  const [t, { all }] = await Promise.all([getTranslations("accounts"), readAccounts()]);

  return (
    <AccountForm
      action={createAccountAction}
      initialValues={NEW_ACCOUNT_DEFAULTS}
      overflowOptions={overflowTargetsOf(all.filter((account) => !account.archived))}
      submitLabel={t("addSubmit")}
    />
  );
}

async function ArchivedAccounts() {
  const [t, { all, balances }] = await Promise.all([getTranslations("accounts"), readAccounts()]);
  const archived = all.filter((account) => account.archived);

  if (archived.length === 0) return null;
  return (
    <PageSection id="archived-heading" heading={t("archivedHeading")} card>
      <AccountTable
        caption={t("archivedCaption")}
        accounts={archived}
        allAccounts={all}
        balances={balances}
        fills={new Map()}
      />
    </PageSection>
  );
}

interface AccountTableProps {
  caption: string;
  accounts: Account[];
  /** Every account, archived ones included: overflow links can point to any of them. */
  allAccounts: Account[];
  /** Computed balance of each account: opening balance plus its transactions. */
  balances: ReadonlyMap<number, number>;
  /** Fill of each deposit ceiling at the balance of today, as on Home: `balances` counts later transactions too. */
  fills: ReadonlyMap<number, SavingsFill | null>;
}

function AccountTable({ caption, accounts, allAccounts, balances, fills }: AccountTableProps) {
  return (
    <DataTable caption={caption} stacks>
      <AccountsHead />
      <tbody>
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            allAccounts={allAccounts}
            balance={balances.get(account.id) ?? account.openingBalance}
            fill={account.kind === "savings" ? (fills.get(account.id) ?? null) : null}
          />
        ))}
      </tbody>
    </DataTable>
  );
}

async function AccountRow({
  account,
  allAccounts,
  balance,
  fill,
}: {
  account: Account;
  allAccounts: Account[];
  balance: number;
  fill: SavingsFill | null;
}) {
  const [t, tHome, common, locale] = await Promise.all([
    getTranslations("accounts"),
    getTranslations("home"),
    getTranslations("common"),
    getLocale(),
  ]);
  const overflowName = allAccounts.find((other) => other.id === account.overflowAccountId)?.name;
  // An archived referrer is ignored, as in archiveAccount.
  const referrers = allAccounts.filter(
    (other) => !other.archived && other.overflowAccountId === account.id,
  );
  // Why the account has no Archive button.
  const archiveBlocked = account.archived
    ? null
    : referrers.length > 0
      ? t("overflowOf", { names: referrers.map((referrer) => referrer.name).join(", ") })
      : balance !== 0
        ? t("balanceNotZero")
        : null;
  const nameId = `account-${account.id}`;
  const blockedId = `${nameId}-archive`;
  const money = (minorUnits: number) => (
    <Amount>{formatDisplayAmount(minorUnits, account.currency, locale)}</Amount>
  );

  return (
    <tr role="row">
      {/* Named by the account alone: the other cells of the row are read after it. */}
      <th
        role="rowheader"
        scope="row"
        aria-labelledby={nameId}
        aria-describedby={archiveBlocked === null ? undefined : blockedId}
        className="py-2"
      >
        <span className="flex flex-col">
          <span id={nameId}>{account.name}</span>
          <span className="text-caption text-text-muted">
            {fill === null
              ? `${t(`kinds.${account.kind as AccountKind}`)} · ${account.currency}`
              : formatAccountDetail(
                  savingsDetail(
                    { ceiling: account.depositCeiling, overflowTargetName: overflowName ?? null },
                    fill,
                  ),
                  account.currency,
                  locale,
                  tHome,
                )}
          </span>
          {fill === null ? null : <FillMeter fill={fill} t={tHome} className="mt-1.5 w-30" />}
          {archiveBlocked === null ? null : (
            <span
              id={blockedId}
              className="mt-1.5 max-w-64 text-caption whitespace-normal text-text-muted"
            >
              {archiveBlocked}
            </span>
          )}
        </span>
      </th>
      <td role="cell" data-label={t("columns.openingBalance")} className="text-right">
        {money(account.openingBalance)}
      </td>
      <td role="cell" data-cell="figure" className="text-right">
        {money(balance)}
      </td>
      <td role="cell" data-label={t("columns.depositCeiling")} className="text-right">
        {account.depositCeiling === null ? common("none") : money(account.depositCeiling)}
      </td>
      <td role="cell" data-label={t("columns.overflowAccount")}>
        {overflowName ?? common("none")}
      </td>
      <td role="cell" data-cell="actions">
        {account.archived ? null : (
          <RowActions>
            <RowActionLink
              href={`/accounts/${account.id}/edit`}
              icon={PencilSimple}
              label={t("edit")}
              subject={account.name}
            />
            <RowActionLink
              href={`/accounts/${account.id}/balances`}
              icon={Scales}
              label={t("balances")}
              subject={account.name}
            />
            {archiveBlocked === null ? (
              <ConfirmActionButton
                action={archiveAccountAction.bind(null, account.id)}
                label={common("archive")}
                icon={<Icon icon={Archive} />}
                subject={account.name}
                title={t("archiveTitle", { name: account.name })}
                message={t("archiveMessage")}
                confirmLabel={t("archiveConfirm")}
              />
            ) : null}
          </RowActions>
        )}
      </td>
    </tr>
  );
}
