import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { DataTable, EmptyState, Pill } from "../../components/data-display";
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
// The 640 px threshold of DESIGN section 19: the table and the stacked rows swap at it.
const TABLE_CLASS = "hidden @min-[640px]:block";
const LIST_CLASS = "rounded-card bg-surface p-4 @min-[640px]:hidden";
const NAME_LINK_CLASS =
  "inline-flex min-h-11 items-center font-medium text-text underline-offset-3 hover:underline";

export default async function SimulationsPage() {
  const t = await getTranslations("simulations");

  return (
    <main className="@container mx-auto flex max-w-224 flex-col p-4 sm:p-8">
      <div className="mb-4 flex flex-col items-start gap-2 @min-[640px]:mb-6 @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:justify-between @min-[640px]:gap-4">
        <h1 className="text-heading font-medium">{t("title")}</h1>
        <Link
          href={SETTINGS_PATH}
          className="inline-flex min-h-11 items-center px-2 font-medium underline underline-offset-3 hover:decoration-2"
        >
          {t("settingsLink")}
        </Link>
      </div>
      <div className="flex flex-col gap-4">
        <NewScenarioForm />
        <Suspense fallback={<ScenarioListLoading />}>
          <ScenarioList />
        </Suspense>
      </div>
    </main>
  );
}

// Shared with the skeleton, so the column headings cannot drift apart.
function ScenarioHead() {
  const t = useTranslations("simulations");

  return (
    <thead>
      <tr>
        <th scope="col">{t("columns.name")}</th>
        <th scope="col">{t("columns.status")}</th>
        <th scope="col" className="text-right">
          {t("columns.modifications")}
        </th>
        <th scope="col" className="text-right">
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
  /** The phone line: "3 modifications". */
  summary: string;
  /** Null for the reference, which has no action. */
  actions: ((align: "start" | "end") => ReactNode) | null;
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
    name: <span className="inline-flex min-h-11 items-center font-medium">{t("reference")}</span>,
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
    actions: (align) => (
      <ScenarioActions
        align={align}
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
  const empty =
    rows.length === 0 ? (
      <div className="mt-4">
        <EmptyState>{t("empty")}</EmptyState>
      </div>
    ) : null;

  return (
    <>
      <div className={TABLE_CLASS}>
        <DataTable caption={t("caption")} hideCaption after={empty}>
          <ScenarioHead />
          <tbody>
            {items.map((item) => (
              <tr key={item.key}>
                <th scope="row">{item.name}</th>
                <td>
                  <Pill>{item.status}</Pill>
                </td>
                <td className="text-right tabular-nums">{item.count}</td>
                <td>{item.actions?.("end")}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
      <div className={LIST_CLASS}>
        <ul>
          {items.map((item) => (
            <li key={item.key} className="border-t border-divider py-3 first:border-t-0 first:pt-0">
              {item.name}
              <p className="flex flex-wrap items-center gap-2">
                <Pill>{item.status}</Pill>
                <span className="text-caption text-text-muted">{item.summary}</span>
              </p>
              {item.actions === null ? null : <div className="mt-1">{item.actions("start")}</div>}
            </li>
          ))}
        </ul>
        {empty}
      </div>
    </>
  );
}
