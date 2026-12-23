import { ArrowsLeftRight, Wallet } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { Amount } from "../../../components/amount";
import { BackLink } from "../../../components/back-link";
import { EmptyState } from "../../../components/data-display";
import { EstimateBlock } from "../../../components/estimate-block";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { PageSection } from "../../../components/page-section";
import {
  SkeletonBlock,
  SkeletonLine,
  SkeletonRegion,
  SkeletonRows,
} from "../../../components/skeleton";
import { SplitColumns } from "../../../components/split-columns";
import { formatDisplayAmount } from "../../../domain/money";
import { todayIn } from "../../../i18n/dates";
import { readAccounts } from "../../accounts/accounts-data";
import { AddAccount } from "../../accounts/add-account";
import { requireSession } from "../../auth/session";
import { AddTransactionLink } from "../../transactions/add-transaction-link";
import { readEstimationSettings, type EstimationSettings } from "../data";
import { describeEstimateRow } from "./estimate-rows";
import { EstimateLinesForm, EstimationWindowForm } from "./estimation-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.settings");
  return { title: t("metaTitle") };
}

export default async function EstimationSettingsPage() {
  const t = await getTranslations("simulations.settings");

  return (
    <Page width="wide">
      <PageHeader
        title={t("title")}
        back={<BackLink href="/simulations">{t("back")}</BackLink>}
        isCompact
      >
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>
      <Suspense fallback={<EstimationSettingsLoading />}>
        <EstimationSettingsContent />
      </Suspense>
    </Page>
  );
}

/** The window and the total in the rail, the lines in the main column (DESIGN section 29). */
function SettingsColumns({ rail, lines }: { rail: ReactNode; lines: ReactNode }) {
  const t = useTranslations("simulations.settings");

  return (
    <SplitColumns
      rail={
        <PageSection id="estimation-window-heading" heading={t("windowFormLabel")} card>
          {rail}
        </PageSection>
      }
    >
      <PageSection id="estimate-lines-heading" heading={t("linesHeading")} card>
        {lines}
      </PageSection>
    </SplitColumns>
  );
}

function EstimationSettingsLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("forms")}>
      <SettingsColumns
        rail={
          <>
            <SkeletonLine size="label" width="3/4" />
            <div className="flex gap-2">
              <SkeletonBlock className="h-11 w-12 rounded-pill" />
              <SkeletonBlock className="h-11 w-12 rounded-pill" />
              <SkeletonBlock className="h-11 w-12 rounded-pill" />
            </div>
            <SkeletonBlock className="h-40 rounded-control" />
          </>
        }
        lines={
          <div>
            <SkeletonRows columns={6} rows={3} rowClassName="h-16 border-t border-divider" />
          </div>
        }
      />
    </SkeletonRegion>
  );
}

function EstimateTotal({ total, locale }: { total: EstimationSettings["total"]; locale: string }) {
  const t = useTranslations("simulations.settings");

  return (
    <EstimateBlock
      title={t("estimateLabel")}
      figure={t.rich("totalPerMonth", {
        // Spending leaves the accounts; zero has no sign.
        amount: formatDisplayAmount(total.amount === 0 ? 0 : -total.amount, total.currency, locale),
        value: (chunks) => (
          <span className="whitespace-nowrap">
            <Amount>{chunks}</Amount>
          </span>
        ),
        unit: (chunks) => (
          <span className="text-caption whitespace-nowrap text-text-muted">{chunks}</span>
        ),
      })}
    >
      <p>{t("estimateNote")}</p>
      {total.missingCurrencies.length > 0 ? (
        <p>
          {t("missingCurrencies", {
            currencies: new Intl.ListFormat(locale, { type: "conjunction" }).format(
              total.missingCurrencies,
            ),
          })}
        </p>
      ) : null}
    </EstimateBlock>
  );
}

async function EstimationSettingsContent() {
  // Inside the `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const today = todayIn(await getTimeZone(), new Date());
  const [settings, t, locale] = await Promise.all([
    readEstimationSettings(today),
    getTranslations("simulations.settings"),
    getLocale(),
  ]);

  const rows = settings.rows.map((row) =>
    describeEstimateRow(row, settings.window, (key, values) => t(key, values), locale),
  );
  // Remounts the overrides form when the stored overrides change after a save or reset.
  const overridesKey = rows.map((row) => `${row.key}:${row.overrideValue}`).join("|");

  return (
    <SettingsColumns
      rail={
        <>
          <EstimationWindowForm stored={settings.window} />
          <EstimateTotal total={settings.total} locale={locale} />
        </>
      }
      lines={
        rows.length === 0 ? (
          <NoEstimateLines />
        ) : (
          <EstimateLinesForm key={overridesKey} rows={rows} />
        )
      }
    />
  );
}

/** Estimates come from transactions, which need an account first. */
async function NoEstimateLines() {
  const [t, transactions, { all }] = await Promise.all([
    getTranslations("simulations.settings"),
    getTranslations("transactions"),
    readAccounts(),
  ]);

  if (all.every((account) => account.archived)) {
    return (
      <EmptyState icon={Wallet} action={<AddAccount />}>
        {transactions("needAccountBefore")}
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={ArrowsLeftRight} action={<AddTransactionLink />}>
      {t("empty")}
    </EmptyState>
  );
}
