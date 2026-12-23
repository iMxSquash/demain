import { ChartLine, SlidersHorizontal } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { DataTable, EmptyState, Pill } from "../../components/data-display";
import { FocusKeeper } from "../../components/focus-keeper";
import { Icon } from "../../components/icon";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { PillLink } from "../../components/pill-link";
import { SkeletonDataTable, SkeletonRegion } from "../../components/skeleton";
import { formatCalendarDate } from "../../i18n/dates";
import { requireSession } from "../auth/session";
import { readScenarioRows, type ScenarioRow } from "./data";
import { NewScenarioForm, ScenarioActions } from "./scenario-controls";
import { scenarioPath } from "./scenario-name";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations");
  return { title: t("metaTitle") };
}

const SETTINGS_PATH = "/simulations/settings";
const NAME_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-[4px] underline decoration-1 underline-offset-4 hover-fine:decoration-2";
// The two forms of the count: a column of the table, a line beside the status once the rows are
// stacked, under 561 px (`stacks` of `DataTable`, whose own `display` these must win over).
const COUNT_CELL_CLASS = "text-right @max-[561px]:hidden!";
const COUNT_LINE_CLASS = "text-caption text-text-muted @min-[561px]:hidden";

export default async function SimulationsPage() {
  const t = await getTranslations("simulations");

  return (
    <Page>
      <PageHeader
        title={t("title")}
        actions={
          <PillLink href={SETTINGS_PATH}>
            <Icon icon={SlidersHorizontal} size={18} />
            {t("settingsLink")}
          </PillLink>
        }
      />
      <PageSection id="new-scenario-heading" heading={t("newHeading")} card>
        <NewScenarioForm />
      </PageSection>
      <PageSection id="scenarios" heading={t("listHeading")} takesFocus card>
        <Suspense fallback={<ScenarioListLoading />}>
          <ScenarioList />
        </Suspense>
      </PageSection>
    </Page>
  );
}

// Shared with the skeleton, so the column headings cannot drift apart.
function ScenarioHead() {
  const t = useTranslations("simulations");

  return (
    <thead>
      <tr role="row">
        <th role="columnheader" scope="col">
          {t("columns.name")}
        </th>
        <th role="columnheader" scope="col">
          {t("columns.status")}
        </th>
        <th role="columnheader" scope="col" className={COUNT_CELL_CLASS}>
          {t("columns.modifications")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.actions")}
        </th>
      </tr>
    </thead>
  );
}

function ScenarioListLoading() {
  const t = useTranslations("simulations");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("caption")}
        hideCaption
        stacks
        head={<ScenarioHead />}
        columns={["start", "start", "end", "end"]}
        rows={3}
      />
    </SkeletonRegion>
  );
}

/** What each row shows, its words already in the language of the request. */
interface ListItem {
  key: string;
  name: ReactNode;
  status: string;
  /** The table cell: "3", "None". */
  count: string;
  /** The line of a stacked row: "3 modifications". */
  summary: string;
  /** Null for the reference, which has no action. */
  actions: ReactNode;
}

async function ScenarioList() {
  // Inside the `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, common, locale, rows] = await Promise.all([
    getTranslations("simulations"),
    getTranslations("common"),
    getLocale(),
    readScenarioRows(),
  ]);

  // The constant pace is always there and not stored (D14): its name leads nowhere yet, so it is text.
  const reference: ListItem = {
    key: "reference",
    name: <span className="inline-flex min-h-11 items-center">{t("reference")}</span>,
    status: t("status.reference"),
    count: common("none"),
    summary: t("referenceSummary"),
    actions: null,
  };
  const toItem = (row: ScenarioRow): ListItem => ({
    key: String(row.id),
    name: (
      <Link href={scenarioPath(row.id)} className={NAME_LINK_CLASS}>
        {row.name}
      </Link>
    ),
    status:
      row.validatedAt === null
        ? t("status.draft")
        : t("status.validated", { date: formatCalendarDate(row.validatedAt, locale) }),
    count: row.modificationCount === 0 ? common("none") : String(row.modificationCount),
    summary: t("modificationSummary", { count: row.modificationCount }),
    actions: (
      <ScenarioActions
        id={row.id}
        name={row.name}
        isDraft={row.status === "draft"}
        deleteMessage={
          row.status === "draft"
            ? t("deleteDraft", { count: row.modificationCount })
            : t("deleteValidated", {
                count: row.modificationCount,
                planned: row.plannedItemCount,
              })
        }
      />
    ),
  });
  const items = [reference, ...rows.map(toItem)];

  return (
    <FocusKeeper ids={rows.map(({ id }) => String(id))} headingId="scenarios">
      <DataTable
        caption={t("caption")}
        hideCaption
        stacks
        after={
          rows.length === 0 ? <EmptyState icon={ChartLine}>{t("empty")}</EmptyState> : undefined
        }
      >
        <ScenarioHead />
        <tbody>
          {items.map((item) => (
            <tr key={item.key} role="row">
              <th role="rowheader" scope="row">
                {/* A long name wraps instead of pushing the actions out of the card. */}
                <span className="break-words whitespace-normal">{item.name}</span>
              </th>
              <td role="cell">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Pill>{item.status}</Pill>
                  <span className={COUNT_LINE_CLASS}>{item.summary}</span>
                </span>
              </td>
              <td role="cell" className={COUNT_CELL_CLASS}>
                {item.count}
              </td>
              <td role="cell" data-cell="actions">
                {item.actions}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </FocusKeeper>
  );
}
