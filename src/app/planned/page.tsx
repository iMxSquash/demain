import { CalendarCheck, PencilSimple, Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { DataTable, EmptyState } from "../../components/data-display";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { RowActionLink, RowActions } from "../../components/row-actions";
import { SkeletonBlock, SkeletonDataTable, SkeletonRegion } from "../../components/skeleton";
import { versionInEffectAt } from "../../domain/planned-item";
import { todayIn } from "../../i18n/dates";
import { AddAccount } from "../accounts/add-account";
import { AddPlannedItem } from "./add-planned-item";
import { PlannedAmount } from "./planned-amount";
import { readPlanned } from "./planned-data";
import { accountTextOf, scheduleText } from "./planned-item-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("planned");
  return { title: t("metaTitle") };
}

// The sections show their heading at once and hold only the data in a `Suspense`, so a slow read
// never delays the rest of the page.
export default async function PlannedPage() {
  const t = await getTranslations("planned");

  return (
    <Page>
      <PageHeader
        title={t("title")}
        actions={
          <Suspense fallback={<SkeletonBlock className="h-11 w-56 rounded-pill" />}>
            <AddAction />
          </Suspense>
        }
      />

      <PageSection id="list-heading" heading={t("listHeading")} card>
        <Suspense fallback={<PlannedListLoading />}>
          <PlannedList />
        </Suspense>
      </PageSection>
    </Page>
  );
}

/** What can be added now. Without anything the list holds the only button: an account comes first. */
async function AddAction() {
  const { items, accounts } = await readPlanned();

  if (accounts.some((account) => !account.archived)) return <AddPlannedItem variant="primary" />;
  return items.length === 0 ? null : <AddAccount variant="primary" />;
}

function PlannedListLoading() {
  const t = useTranslations("planned");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("listCaption")}
        stacks
        head={<PlannedHead />}
        columns={["start", "start", "start", "start", "end", "end"]}
        rows={3}
      />
    </SkeletonRegion>
  );
}

// Shared with the skeleton, so the column headings cannot drift apart.
function PlannedHead() {
  const t = useTranslations("planned");
  const common = useTranslations("common");

  return (
    <thead>
      <tr role="row">
        {(["name", "kind", "schedule", "account"] as const).map((column) => (
          <th key={column} role="columnheader" scope="col">
            {t(`columns.${column}`)}
          </th>
        ))}
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.amount")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {common("actions")}
        </th>
      </tr>
    </thead>
  );
}

async function PlannedList() {
  const [t, locale, timeZone, { items, accounts }] = await Promise.all([
    getTranslations("planned"),
    getLocale(),
    getTimeZone(),
    readPlanned(),
  ]);
  // Read here, never in the cached read: a cached "today" would go stale.
  const today = todayIn(timeZone, new Date());

  if (items.length === 0) {
    if (accounts.every((account) => account.archived)) {
      return (
        <EmptyState icon={Wallet} action={<AddAccount />}>
          {t("noAccount")}
        </EmptyState>
      );
    }
    return (
      <EmptyState icon={CalendarCheck} action={<AddPlannedItem />}>
        {t("empty")}
      </EmptyState>
    );
  }

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));

  return (
    <DataTable caption={t("listCaption")} stacks>
      <PlannedHead />
      <tbody>
        {items.map((item) => (
          <tr key={item.id} role="row">
            <th role="rowheader" scope="row">
              {item.name}
            </th>
            <td role="cell" data-label={t("columns.kind")}>
              {t(`kinds.${item.kind}`)}
            </td>
            <td role="cell" data-label={t("columns.schedule")}>
              {scheduleText((key, values) => t(key, values), locale, item, today)}
            </td>
            <td role="cell" data-label={t("columns.account")}>
              {accountTextOf(item, accountNames, (names) => t("transferAccounts", names))}
            </td>
            <td role="cell" data-cell="figure" className="text-right">
              <PlannedAmount
                kind={item.kind}
                amount={versionInEffectAt(item.versions, today).amount}
                currency={accountById.get(item.accountId)?.currency ?? ""}
                locale={locale}
              />
            </td>
            <td role="cell" data-cell="actions">
              <RowActions>
                <RowActionLink
                  href={`/planned/${item.id}/edit`}
                  icon={PencilSimple}
                  label={t("edit")}
                  subject={item.name}
                />
              </RowActions>
            </td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}
