import { CaretLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Icon } from "../../../components/icon";
import {
  SkeletonBlock,
  SkeletonLine,
  SkeletonRegion,
  SkeletonRows,
} from "../../../components/skeleton";
import { formatAmount } from "../../../domain/money";
import { todayIn } from "../../../i18n/dates";
import { requireSession } from "../../auth/session";
import { readEstimationSettings } from "../data";
import { describeEstimateRow } from "./estimate-rows";
import { EstimateLinesForm, EstimationWindowForm } from "./estimation-forms";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.settings");
  return { title: t("metaTitle") };
}

const SIMULATIONS_PATH = "/simulations";

export default async function EstimationSettingsPage() {
  const t = await getTranslations("simulations.settings");

  return (
    <main className="@container mx-auto flex max-w-224 flex-col p-4 sm:p-8">
      <div className="mb-2 -ml-2">
        <Link
          href={SIMULATIONS_PATH}
          className="inline-flex min-h-11 items-center gap-1 rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2"
        >
          <Icon icon={CaretLeft} />
          {t("back")}
        </Link>
      </div>
      <div className="mb-4 @min-[640px]:mb-6">
        <h1 className="text-heading font-medium">{t("title")}</h1>
        <p className="mt-2 text-text-muted">{t("intro")}</p>
      </div>
      <Suspense fallback={<EstimationSettingsLoading />}>
        <EstimationSettingsContent />
      </Suspense>
    </main>
  );
}

function EstimationSettingsLoading() {
  const t = useTranslations("simulations.settings");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("forms")} className="flex flex-col gap-4">
      <div className="skeleton-card flex flex-col gap-4 rounded-card bg-surface p-4 @min-[640px]:p-6">
        <div className="flex flex-col gap-3">
          <SkeletonLine size="caption" width="1/4" />
          <div className="flex gap-3">
            <SkeletonBlock className="h-11 w-14 rounded-pill" />
            <SkeletonBlock className="h-11 w-14 rounded-pill" />
            <SkeletonBlock className="h-11 w-14 rounded-pill" />
          </div>
          <SkeletonLine size="caption" width="3/4" />
        </div>
        <SkeletonBlock className="h-11 w-32 self-start rounded-pill" />
      </div>
      <div className="skeleton-card rounded-card bg-surface p-4 @min-[640px]:p-6">
        <h2 className="mb-4 text-title font-medium">{t("linesHeading")}</h2>
        <SkeletonBlock className="mb-4 h-32 rounded-control" />
        <SkeletonRows columns={6} rows={3} rowClassName="h-16 border-t border-divider px-2" />
      </div>
    </SkeletonRegion>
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
  // Spending is shown as what leaves the accounts, without a "-0".
  const formattedTotal = formatAmount(
    settings.total.amount === 0 ? 0 : -settings.total.amount,
    settings.total.currency,
    locale,
  );
  // Remounts the overrides form when the stored overrides change after a save or reset.
  const overridesKey = rows.map((row) => `${row.key}:${row.overrideValue}`).join("|");

  return (
    <div className="flex flex-col gap-4">
      <EstimationWindowForm key={settings.window} stored={settings.window} />
      <EstimateLinesForm
        key={overridesKey}
        rows={rows}
        total={{ formatted: formattedTotal, missingCurrencies: settings.total.missingCurrencies }}
      />
    </div>
  );
}
