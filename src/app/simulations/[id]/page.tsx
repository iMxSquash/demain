import { CaretLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { EmptyState, Pill } from "../../../components/data-display";
import { Icon } from "../../../components/icon";
import { SkeletonLine, SkeletonRegion, SkeletonRows } from "../../../components/skeleton";
import { formatCalendarDate, todayIn } from "../../../i18n/dates";
import { requireSession } from "../../auth/session";
import { accountTextOf, scheduleText } from "../../planned/planned-item-view";
import { readComparison, readScenarioPage, type ScenarioPageData } from "../data";
import { ScenarioActions } from "../scenario-controls";
import { FocusedHeading } from "./focused-heading";
import { AddModificationMenu, ModificationList } from "./modification-list";
import {
  addMenuItems,
  alsoChangedTexts,
  CARD_CLASS,
  modificationRows,
  PlannedItemsCreated,
} from "./scenario-view";

// A static title: the name would need the database before the session is checked.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.editor");
  return { title: t("metaTitle") };
}

/** The comparison that reports the problems of a draft: the default horizon (D12). */
const PROBLEM_HORIZON = { kind: "months", months: 12 } as const;

export default async function ScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTranslations("simulations.editor");

  return (
    <main className="@container mx-auto flex max-w-224 flex-col p-4 sm:p-8">
      <div className="mb-2 -ml-2">
        <Link
          href="/simulations"
          className="inline-flex min-h-11 items-center gap-1 rounded-pill px-2 font-medium underline underline-offset-3 hover:decoration-2"
        >
          <Icon icon={CaretLeft} />
          {t("back")}
        </Link>
      </div>
      <Suspense fallback={<ScenarioLoading />}>
        <Scenario params={params} />
      </Suspense>
    </main>
  );
}

function ScenarioLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")} className="flex flex-col gap-4">
      <SkeletonLine size="heading" width="1/3" />
      <div className={`skeleton-card ${CARD_CLASS}`}>
        <SkeletonRows columns={2} rows={3} rowClassName="h-16 border-t border-divider" />
      </div>
    </SkeletonRegion>
  );
}

async function Scenario({ params }: { params: Promise<{ id: string }> }) {
  // Inside the `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const today = todayIn(await getTimeZone(), new Date());
  const data = await readScenarioPage(id);
  if (data === null) notFound();
  const isDraft = data.scenario.status === "draft";
  // A validated scenario is never compared, and its page shows no problem (D14).
  const comparison = isDraft
    ? await readComparison({ scenarioIds: [id], choice: PROBLEM_HORIZON, today })
    : null;
  const problems = comparison?.ok
    ? (comparison.comparison.simulations.find((simulation) => simulation.scenarioId === id)
        ?.problems ?? [])
    : [];
  const [t, simulations, planned, locale] = await Promise.all([
    getTranslations("simulations.editor"),
    getTranslations("simulations"),
    getTranslations("planned"),
    getLocale(),
  ]);
  const translate = (key: string, values?: Record<string, string | number>) =>
    t(key as "metaTitle", values);
  const { scenario } = data;
  const rows = modificationRows({ ...data, problems, t: translate, locale });
  const count = scenario.modifications.length;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        {isDraft ? (
          <h1 className="text-heading font-medium">{scenario.name}</h1>
        ) : (
          <FocusedHeading>{scenario.name}</FocusedHeading>
        )}
        <p className="flex flex-wrap items-center gap-2">
          <Pill>
            {scenario.validatedAt === null
              ? simulations("status.draft")
              : simulations("status.validated", {
                  date: formatCalendarDate(scenario.validatedAt, locale),
                })}
          </Pill>
          <span className="text-caption text-text-muted">
            {isDraft ? simulations("modificationSummary", { count }) : t("readOnly")}
          </span>
        </p>
        <ScenarioActions
          align="start"
          leaveOnDelete
          id={scenario.id}
          name={scenario.name}
          isDraft={isDraft}
          deleteMessage={
            isDraft
              ? simulations("deleteDraft", { count })
              : simulations("deleteValidated", { count, planned: data.plannedItems.length })
          }
        />
      </header>

      <section aria-labelledby="modifications" className={CARD_CLASS}>
        <h2 id="modifications" className="mb-2 text-title font-medium">
          {t("modificationsHeading")}
        </h2>
        {rows.length === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <ModificationList rows={rows} isDraft={isDraft} />
        )}
        {isDraft ? <AddModificationMenu items={addMenuItems(id, translate)} /> : null}
      </section>

      {isDraft ? null : (
        <PlannedItemsCreated
          items={createdItems(data, t, planned, locale, today)}
          alsoChanged={alsoChangedTexts(scenario.validationRecord, translate, locale)}
        />
      )}
    </div>
  );
}

/** "Monthly on day 15, Current account", worded as on the planned items page. */
function createdItems(
  { plannedItems, accounts }: ScenarioPageData,
  t: Awaited<ReturnType<typeof getTranslations<"simulations.editor">>>,
  planned: Awaited<ReturnType<typeof getTranslations<"planned">>>,
  locale: string,
  today: string,
) {
  const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
  return plannedItems.map((item) => ({
    id: item.id,
    name: item.name,
    detail: t("plannedDetail", {
      schedule: scheduleText((key, values) => planned(key, values), locale, item, today),
      account: accountTextOf(item, accountNames, (names) => planned("transferAccounts", names)),
    }),
  }));
}
