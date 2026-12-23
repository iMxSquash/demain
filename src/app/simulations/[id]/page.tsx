import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { TextWithAmounts } from "../../../components/amount";
import { BackLink } from "../../../components/back-link";
import { EmptyState } from "../../../components/data-display";
import { Page } from "../../../components/page";
import { PageHeader, PageHeaderSkeleton } from "../../../components/page-header";
import { PageSection } from "../../../components/page-section";
import { SkeletonRegion, SkeletonRows } from "../../../components/skeleton";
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
  distinctCurrencies,
  modificationRows,
  PlannedItemsCreated,
  ScenarioMeta,
} from "./scenario-view";

// A static title: the name would need the database before the session is checked.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.editor");
  return { title: t("metaTitle") };
}

/** The comparison that reports the problems of a draft: the default horizon (D12). */
const PROBLEM_HORIZON = { kind: "months", months: 12 } as const;

export default function ScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page>
      <Suspense fallback={<ScenarioLoading />}>
        <Scenario params={params} />
      </Suspense>
    </Page>
  );
}

function BackToSimulations() {
  const t = useTranslations("simulations.editor");
  return <BackLink href="/simulations">{t("back")}</BackLink>;
}

function ScenarioLoading() {
  const t = useTranslations("simulations.editor");
  const loading = useTranslations("loading");

  return (
    <>
      <PageHeaderSkeleton back={<BackToSimulations />} />
      <PageSection id="modifications-loading" heading={t("modificationsHeading")} card>
        <SkeletonRegion label={loading("table")}>
          <SkeletonRows columns={2} rows={3} rowClassName="h-16 border-t border-divider" />
        </SkeletonRegion>
      </PageSection>
    </>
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
  // Those of the record: its accounts can be gone.
  const recordCurrencies = distinctCurrencies(
    (scenario.validationRecord ?? []).filter((entry) => "currency" in entry),
  );

  const header = {
    title: scenario.name,
    back: <BackToSimulations />,
    actions: (
      <ScenarioActions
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
    ),
    children: (
      <ScenarioMeta
        status={
          scenario.validatedAt === null
            ? simulations("status.draft")
            : simulations("status.validated", {
                date: formatCalendarDate(scenario.validatedAt, locale),
              })
        }
      >
        {isDraft ? simulations("modificationSummary", { count }) : t("readOnly")}
      </ScenarioMeta>
    ),
  };

  return (
    <>
      {isDraft ? <PageHeader {...header} /> : <FocusedHeading {...header} />}

      <PageSection id="modifications" heading={t("modificationsHeading")} card>
        <div className="@container flex flex-col gap-5">
          {rows.length === 0 ? <EmptyState>{t("empty")}</EmptyState> : null}
          {/* Mounted without rows too: it moves the focus after the last one is deleted. */}
          <ModificationList rows={rows} isDraft={isDraft} />
          {isDraft ? <AddModificationMenu items={addMenuItems(id, translate)} /> : null}
        </div>
      </PageSection>

      {isDraft ? null : (
        <PlannedItemsCreated
          items={createdItems(data, t, planned, locale, today)}
          alsoChanged={alsoChangedTexts(scenario.validationRecord, translate, locale).map(
            (text, index) => (
              <TextWithAmounts key={index} text={text} currency={recordCurrencies} />
            ),
          )}
        />
      )}
    </>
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
