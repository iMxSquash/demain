import { CaretLeft } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { Fragment, Suspense, type ReactNode } from "react";

import { BarChart } from "../../../charts/bar-chart";
import type { BarChartData } from "../../../charts/bar-chart-types";
import { BarTable } from "../../../charts/bar-table";
import { CategoryBars, CategoryTable } from "../../../charts/category-bars";
import type { CategorySimulation } from "../../../charts/category-bars-geometry";
import { LineSample, SimulationChart } from "../../../charts/simulation-chart";
import { SimulationTable } from "../../../charts/trajectory-table";
import type { SimulationData } from "../../../charts/trajectory-types";
import { CHIP_HOVER_CLASS, CHIP_PILL_CLASS } from "../../../components/chip";
import { EmptyState, Pill } from "../../../components/data-display";
import { buttonClass } from "../../../components/button-class";
import { Disclosure } from "../../../components/disclosure";
import { Icon } from "../../../components/icon";
import { Notice } from "../../../components/notice";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../../components/skeleton";
import { formatAmount } from "../../../domain/money";
import type { Comparison } from "../../../domain/simulation-comparison";
import {
  formatCalendarDate,
  formatDayMonth,
  formatMonth,
  formatShortMonth,
  todayIn,
} from "../../../i18n/dates";
import { requireSession } from "../../auth/session";
import { readChartMonths } from "../../real-chart-data";
import { CARD_CLASS, flattenRows, modificationRows } from "../[id]/scenario-view";
import { readComparison, readScenarioPage, readScenarioRows, type ScenarioPageData } from "../data";
import { validatePath } from "../scenario-name";
import { CompareForm } from "./compare-form";
import {
  compareErrorText,
  parseCompareQuery,
  type CompareErrorField,
  type CompareFormValues,
  type CompareQuery,
} from "./query";
import {
  barsHref,
  categorySimulations,
  comparisonChartData,
  costWords,
  goalSources,
  INCOME_EXPENSES_ID,
  incomeExpenseChartData,
  shownBars,
  simulationKey,
  unplacedByAccount,
} from "./view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("simulations.compare");
  return { title: t("metaTitle") };
}

const KINDS = ["checking", "savings"] as const;
const CELL_CLASS = "px-3 py-3 align-top";
// The row headers stay in view when the table scrolls sideways on a phone (DESIGN.md 20).
const ROW_HEADER_CLASS = `${CELL_CLASS} sticky left-0 z-10 bg-surface text-left font-medium`;

type Translator = Awaited<ReturnType<typeof getTranslations<"simulations.compare">>>;

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<CompareQuery>;
}) {
  const t = await getTranslations("simulations.compare");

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
      <h1 className="text-heading font-medium">{t("title")}</h1>
      <Suspense fallback={<CompareLoading />}>
        <Compare searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

/** The cards keep their size while the comparison is evaluated (DESIGN.md sections 11 and 20). */
function CompareLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")} className="mt-4 flex flex-col gap-4">
      <SkeletonLine width="1/2" />
      {["h-72", "h-[52rem]", "h-96", "h-72"].map((height, index) => (
        <div key={index} className={`skeleton-card ${CARD_CLASS}`}>
          <SkeletonBlock className={`block ${height} w-full rounded-control`} />
        </div>
      ))}
    </SkeletonRegion>
  );
}

async function Compare({ searchParams }: { searchParams: Promise<CompareQuery> }) {
  // Inside the `Suspense`, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  const query = await searchParams;
  // The page reads the database and the clock: it must run per request.
  await connection();
  const [t, feedback, locale, timeZone, scenarios] = await Promise.all([
    getTranslations("simulations.compare"),
    getTranslations("feedback"),
    getLocale(),
    getTimeZone(),
    readScenarioRows(),
  ]);
  const today = todayIn(timeZone, new Date());
  const drafts = scenarios.filter(({ status }) => status === "draft");
  if (drafts.length === 0) {
    return (
      <div className="mt-4">
        <EmptyState action={{ href: "/simulations", label: t("emptyAction") }}>
          {t("empty")}
        </EmptyState>
      </div>
    );
  }

  const parsed = parseCompareQuery(query, today, scenarios);
  const errors: Partial<Record<CompareErrorField, string>> = {};
  for (const error of parsed.errors) errors[error.field] ??= compareErrorText(error, t, locale);
  const { request } = parsed;
  const [result, pages, chart] =
    request === null
      ? [null, [], null]
      : await Promise.all([
          readComparison({ ...request, today }),
          Promise.all(request.scenarioIds.map((id) => readScenarioPage(id))),
          readChartMonths(today),
        ]);
  // A scenario deleted or validated since the list was read: refused, never half drawn.
  if (result?.ok === false) errors.scenarios = feedback(result.error.key, result.error.values);
  else if (pages.some((page) => page === null)) errors.scenarios = feedback("scenarioMissing");
  const comparison = result?.ok && errors.scenarios === undefined ? result.comparison : null;
  const categoryNames = result?.ok ? result.categoryNames : {};

  const form = (
    <section className={CARD_CLASS}>
      <CompareForm
        today={today}
        drafts={drafts.map(({ id, name }) => ({ id, name }))}
        values={parsed.form}
        errors={errors}
      />
    </section>
  );
  if (comparison === null || chart === null) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        {Object.keys(errors).length === 0 ? (
          <p className="text-text-muted">{t("chooseFirst")}</p>
        ) : null}
        {form}
      </div>
    );
  }

  const { months: realMonths, referenceCurrency } = chart;
  const draftPages = pages.filter((page) => page !== null);
  const date = (value: string) => formatCalendarDate(value, locale);
  const { range } = comparison;
  const format = {
    reference: t("form.reference"),
    month: (key: string) => ({
      key,
      label: formatMonth(key, locale),
      tickLabel: formatShortMonth(key, locale),
    }),
    money: (minorUnits: number) => formatAmount(minorUnits, referenceCurrency, locale),
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-muted">
        {t("summary", {
          count: comparison.simulations.length - 1,
          from: date(range.from),
          to: date(range.to),
        })}
      </p>
      <MissingRates
        comparison={comparison}
        pages={draftPages}
        referenceCurrency={referenceCurrency}
        t={t}
        locale={locale}
      />
      {form}
      <Balances
        data={KINDS.map((kind) => comparisonChartData(realMonths, comparison, kind, format))}
        currency={referenceCurrency}
        locale={locale}
      />
      <Indicators
        comparison={comparison}
        pages={draftPages}
        currency={referenceCurrency}
        locale={locale}
      />
      <IncomeExpenses
        data={incomeExpenseChartData(comparison, format)}
        shownId={shownBars(query.bars, comparison.simulations)}
        form={parsed.form}
        firstMonthNote={formatDayMonth(today, locale)}
        currency={referenceCurrency}
        locale={locale}
      />
      <Categories
        simulations={categorySimulations(comparison, format.reference)}
        categoryNames={categoryNames}
        from={date(range.from)}
        to={date(range.to)}
        currency={referenceCurrency}
        locale={locale}
      />
      <ValidateDrafts drafts={draftPages.map(({ scenario }) => scenario)} />
    </div>
  );
}

/** The last card: validating comes after comparing (journey 5), one link per draft compared. */
async function ValidateDrafts({ drafts }: { drafts: readonly { id: number; name: string }[] }) {
  const t = await getTranslations("simulations");

  return (
    <section aria-labelledby="compare-validate" className={CARD_CLASS}>
      <h2 id="compare-validate" className="mb-2 text-title font-medium">
        {t("compare.validateHeading")}
      </h2>
      <p className="mb-4 text-text-muted">{t("compare.validateIntro")}</p>
      <ul className="flex flex-wrap gap-2">
        {drafts.map(({ id, name }) => (
          <li key={id} className="w-full @min-[640px]:w-auto">
            <Link href={validatePath(id)} className={`${buttonClass("secondary")} w-full`}>
              {t("validateLabel", { name })}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The currencies without a rate, with the accounts they leave out (D10, `missingRates`). */
async function MissingRates({
  comparison,
  pages,
  referenceCurrency,
  t,
  locale,
}: {
  comparison: Comparison;
  pages: readonly ScenarioPageData[];
  referenceCurrency: string;
  t: Translator;
  locale: string;
}) {
  const missing = comparison.simulations[0]?.indicators.missingRates ?? [];
  if (missing.length === 0) return null;
  const editor = await getTranslations("simulations.editor");
  // Every page holds every account; the indicators leave archived accounts out, so do the names.
  const accounts = pages[0]?.accounts ?? [];
  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  return (
    <div className="flex flex-col gap-2">
      {missing.map((currency) => {
        const names = accounts
          .filter((account) => !account.archived && account.currency === currency)
          .map(({ name }) => name);
        return (
          <Notice key={currency} label={editor("problemLabel")}>
            {t("missingRate", {
              currency,
              reference: referenceCurrency,
              accounts: list.format(names),
            })}
          </Notice>
        );
      })}
    </div>
  );
}

/** Diagram 1: Checking then Savings, each with its data table in a closed Disclosure. */
async function Balances({
  data,
  currency,
  locale,
}: {
  data: SimulationData[];
  currency: string;
  locale: string;
}) {
  const [t, c, kinds] = await Promise.all([
    getTranslations("simulations.compare.balances"),
    getTranslations("comparisonChart"),
    getTranslations("accounts.kinds"),
  ]);
  const kindText = {
    realShared: c("kinds.realShared"),
    todayShared: c("kinds.todayShared"),
    today: c("kinds.today"),
    simulated: c("kinds.simulated"),
    everySimulation: c("everySimulation"),
    sharedValue: c.raw("sharedValue") as string,
  };
  const chartText = {
    ...kindText,
    upToToday: c("upToToday"),
    simulatedZone: c("simulatedZone"),
    estimate: c("estimate"),
    legend: c("legend"),
    zoomIn: c("zoomIn"),
    zoomOut: c("zoomOut"),
    showAll: c("showAll"),
    zoomGroup: c.raw("zoomGroup") as string,
    range: c.raw("range") as string,
    showing: c.raw("showing") as string,
  };

  return (
    <section aria-labelledby="compare-balances" className={CARD_CLASS}>
      <h2 id="compare-balances" className="text-title font-medium">
        {t("heading")}
      </h2>
      <p className="mb-2 text-text-muted">{t("intro")}</p>
      <div className="flex flex-col gap-8">
        {KINDS.map((kind, index) => {
          const kindData = data[index];
          if (kindData === undefined) return null;
          const name = t(kind);
          return (
            <div key={kind} className="flex flex-col gap-2">
              <h3 className="text-body font-medium">{name}</h3>
              <SimulationChart
                {...kindData}
                label={t("chartLabel", { kind: name })}
                hint={c("hint")}
                currency={currency}
                locale={locale}
                text={chartText}
              />
              <Disclosure summary={t("tableSummary", { kind: name })}>
                <div
                  role="region"
                  aria-label={t("tableSummary", { kind: name })}
                  tabIndex={0}
                  className="overflow-x-auto"
                >
                  <SimulationTable
                    {...kindData}
                    text={{
                      ...kindText,
                      caption: t("tableCaption", { kind: kinds(kind).toLowerCase(), currency }),
                      month: c("columns.month"),
                      kind: c("columns.kind"),
                    }}
                  />
                </div>
              </Disclosure>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// The chips of the selector are links, so a choice applies at once, with or without JavaScript.
// The chosen state is a variant, so it wins over the control fill of the chip in the stylesheet.
const SHOWN_CHIP_CLASS = `${CHIP_PILL_CLASS} max-w-full aria-[current=true]:border-primary aria-[current=true]:bg-primary aria-[current=true]:text-on-primary`;

/**
 * Diagram 2: every simulation grouped, or the one chosen in "Simulation shown" (`bars`), with
 * its data table, which keeps every simulation whichever is shown.
 */
async function IncomeExpenses({
  data,
  shownId,
  form,
  firstMonthNote,
  currency,
  locale,
}: {
  data: BarChartData;
  shownId: string | undefined;
  form: CompareFormValues;
  firstMonthNote: string;
  currency: string;
  locale: string;
}) {
  const [t, bars, c] = await Promise.all([
    getTranslations("simulations.compare.incomeExpenses"),
    getTranslations("incomeExpenseChart"),
    getTranslations("comparisonChart"),
  ]);
  const choices = [
    { id: undefined, label: c("everySimulation") },
    ...data.simulations.map(({ id, label }) => ({ id, label })),
  ];

  return (
    <section
      aria-labelledby={`${INCOME_EXPENSES_ID}-heading`}
      id={INCOME_EXPENSES_ID}
      className={CARD_CLASS}
    >
      <h2 id={`${INCOME_EXPENSES_ID}-heading`} className="text-title font-medium">
        {bars("title")}
      </h2>
      <p id={`${INCOME_EXPENSES_ID}-shown`} className="mt-4 mb-3 text-caption font-medium">
        {t("shown")}
      </p>
      <nav aria-labelledby={`${INCOME_EXPENSES_ID}-shown`} className="mb-4 flex flex-wrap gap-3">
        {choices.map(({ id, label }) => {
          const isChosen = id === shownId;
          return (
            <Link
              key={id ?? ""}
              href={barsHref(form, id)}
              scroll={false}
              aria-current={isChosen ? "true" : undefined}
              className={`${SHOWN_CHIP_CLASS} ${isChosen ? "" : CHIP_HOVER_CLASS}`}
            >
              {/* A long name wraps, never cut: the chip reads it whole by sight too. */}
              <span className="min-w-0 py-2 break-words whitespace-normal">{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-col gap-2">
        <BarChart
          {...data}
          shownId={shownId}
          label={bars("title")}
          hint={c("hint")}
          currency={currency}
          locale={locale}
          text={{
            zoomIn: c("zoomIn"),
            zoomOut: c("zoomOut"),
            showAll: c("showAll"),
            zoomGroup: c.raw("zoomGroup") as string,
            range: c.raw("range") as string,
            showing: c.raw("showing") as string,
            estimate: c("estimate"),
            simulated: c("kinds.simulated"),
            income: bars("income"),
            expenses: bars("expenses"),
            legendGrouped: bars("legendGrouped"),
            legendSingle: bars("legendSingle"),
            reading: bars.raw("reading") as string,
          }}
        />
        <Disclosure summary={t("tableSummary")}>
          <BarTable
            {...data}
            firstMonthNote={bars("fromDay", { day: firstMonthNote })}
            text={{
              caption: t("tableCaption", { currency }),
              month: c("columns.month"),
              income: bars("income"),
              expenses: bars("expenses"),
            }}
          />
        </Disclosure>
      </div>
    </section>
  );
}

/** Diagram 3: one block per simulation on the blur, then the same rows in a data table. */
async function Categories({
  simulations,
  categoryNames,
  from,
  to,
  currency,
  locale,
}: {
  simulations: CategorySimulation[];
  categoryNames: Record<number, string>;
  from: string;
  to: string;
  currency: string;
  locale: string;
}) {
  const [t, categories, c] = await Promise.all([
    getTranslations("simulations.compare.categories"),
    getTranslations("categoryChart"),
    getTranslations("comparisonChart"),
  ]);
  const props = {
    simulations,
    categoryNames,
    currency,
    locale,
    text: {
      estimate: c("estimate"),
      uncategorized: categories("uncategorized"),
      other: categories("other"),
      group: categories.raw("group") as string,
      caption: categories("caption"),
      category: categories("category"),
    },
  };

  return (
    <section aria-labelledby="compare-categories" className={CARD_CLASS}>
      <h2 id="compare-categories" className="text-title font-medium">
        {categories("title")}
      </h2>
      <p className="mb-4 text-text-muted">{categories("intro", { from, to })}</p>
      <div className="flex flex-col gap-2">
        <CategoryBars {...props} />
        <Disclosure summary={t("tableSummary")}>
          <CategoryTable {...props} />
        </Disclosure>
      </div>
    </section>
  );
}

interface ProblemNotice {
  id: string;
  text: string;
}

const noticeId = (simulation: string, modificationId: number, index: number) =>
  `problem-${simulation}-${modificationId}-${index}`;

/** Diagram 4 (D10): one column per simulation, in the order of the curves; no blur on a table. */
async function Indicators({
  comparison,
  pages,
  currency,
  locale,
}: {
  comparison: Comparison;
  pages: readonly ScenarioPageData[];
  currency: string;
  locale: string;
}) {
  const [t, editor] = await Promise.all([
    getTranslations("simulations.compare"),
    getTranslations("simulations.editor"),
  ]);
  // An amount never breaks after its minus sign.
  const money = (minorUnits: number) => (
    <span className="whitespace-nowrap">{formatAmount(minorUnits, currency, locale)}</span>
  );
  const date = (value: string) => formatCalendarDate(value, locale);
  const translateEditor = (key: string, values?: Record<string, string | number>) =>
    editor(key as "metaTitle", values);
  const pageOf = new Map(pages.map((page) => [page.scenario.id, page]));
  const { simulations, range } = comparison;
  const none = <span className="text-text-muted">{t("indicators.none")}</span>;

  const columns = simulations.map((simulation) => {
    const key = simulationKey(simulation);
    const page = simulation.scenarioId === null ? undefined : pageOf.get(simulation.scenarioId);
    const name = simulation.name ?? t("form.reference");
    const problemRows =
      page === undefined
        ? []
        : flattenRows(
            modificationRows({
              ...page,
              problems: simulation.problems,
              t: translateEditor,
              locale,
            }),
          ).filter((row) => row.problems.length > 0);
    const notices: ProblemNotice[] = problemRows.flatMap((row) =>
      row.problems.map((text, index) => ({
        id: noticeId(key, row.id, index),
        text: t("indicators.problemNotice", {
          scenario: name,
          label: row.label,
          type: row.typeText,
          text,
        }),
      })),
    );
    const accounts = new Map(page?.accounts.map((account) => [account.id, account]) ?? []);
    const unplaced = unplacedByAccount(
      simulation.goals,
      goalSources(page?.scenario.modifications ?? []),
    ).map(({ accountId, amount }) => {
      const account = accounts.get(accountId);
      return t("indicators.unplacedKept", {
        amount: formatAmount(amount, account?.currency ?? currency, locale),
        account: account?.name ?? "",
      });
    });
    return { key, simulation, name, problemRows, notices, unplaced };
  });
  const hasUnplaced = columns.some(({ unplaced }) => unplaced.length > 0);
  const hasProblems = columns.some(({ notices }) => notices.length > 0);

  const row = (
    label: string,
    detail: string | null,
    cell: (column: (typeof columns)[number]) => ReactNode,
  ) => (
    <tr className="border-t border-divider">
      <th scope="row" className={ROW_HEADER_CLASS}>
        {label}
        {detail === null ? null : (
          <span className="block text-caption font-regular text-text-muted">{detail}</span>
        )}
      </th>
      {columns.map((column) => (
        <td key={column.key} className={`${CELL_CLASS} text-right tabular-nums`}>
          {cell(column)}
        </td>
      ))}
    </tr>
  );

  return (
    <section aria-labelledby="compare-indicators" className={CARD_CLASS}>
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h2 id="compare-indicators" className="text-title font-medium">
          {t("indicators.heading")}
        </h2>
        <Pill>{t("indicators.estimate")}</Pill>
      </div>
      <div
        role="region"
        aria-label={t("indicators.regionLabel")}
        tabIndex={0}
        className="relative overflow-x-auto"
      >
        <table className="w-full border-collapse">
          <caption className="sr-only">
            {t("indicators.caption", { from: date(range.from), to: date(range.to) })}
          </caption>
          <thead>
            <tr>
              <td className={ROW_HEADER_CLASS} />
              {columns.map(({ key, simulation, name }, position) => (
                <th key={key} scope="col" className={`${CELL_CLASS} text-right font-medium`}>
                  <span className="flex flex-col items-end gap-1">
                    <LineSample position={position} />
                    <span className="break-words">{name}</span>
                    <span className="text-caption font-regular text-text-muted">
                      {simulation.scenarioId === null
                        ? t("indicators.reference")
                        : t("indicators.draft")}
                    </span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row(
              t("indicators.finalBalance"),
              t("indicators.finalBalanceDetail", { date: date(range.to) }),
              ({ simulation }) => money(simulation.indicators.finalBalance),
            )}
            {row(t("indicators.minimum"), t("indicators.minimumDetail"), ({ simulation }) => (
              <>
                {money(simulation.indicators.minimum.amount)}
                <span className="block text-caption text-text-muted">
                  {t("indicators.minimumOn", { date: date(simulation.indicators.minimum.date) })}
                </span>
              </>
            ))}
            {row(
              t("indicators.savingsAt", {
                date: date(simulations[0]?.indicators.savingsAt.date ?? range.to),
              }),
              null,
              ({ simulation }) => money(simulation.indicators.savingsAt.amount),
            )}
            {row(t("indicators.totalCost"), t("indicators.totalCostDetail"), ({ simulation }) => {
              const words = costWords(simulation);
              return words.kind === "reference" ? (
                <span className="text-text-muted">{t("indicators.reference")}</span>
              ) : words.kind === "same" ? (
                t("cost.same")
              ) : (
                t(`cost.${words.kind}`, { amount: formatAmount(words.amount, currency, locale) })
              );
            })}
            {hasUnplaced
              ? row(t("indicators.unplaced"), null, ({ unplaced }) =>
                  unplaced.length === 0
                    ? none
                    : unplaced.map((text) => (
                        <span key={text} className="block">
                          {text}
                        </span>
                      )),
                )
              : null}
            {hasProblems
              ? row(t("indicators.problems"), null, ({ key, notices, problemRows }) =>
                  notices.length === 0 ? (
                    none
                  ) : (
                    <>
                      {t("indicators.problemCount", { count: notices.length })}
                      {problemRows.map((problemRow, index) => (
                        <Fragment key={problemRow.id}>
                          {index === 0 ? " (" : ", "}
                          <a
                            href={`#${noticeId(key, problemRow.id, 0)}`}
                            className="underline underline-offset-3"
                          >
                            {problemRow.label}
                          </a>
                          {index === problemRows.length - 1 ? ")" : null}
                        </Fragment>
                      ))}
                    </>
                  ),
                )
              : null}
          </tbody>
        </table>
      </div>
      {hasProblems ? (
        <div className="mt-4 flex flex-col gap-2">
          {columns.flatMap(({ notices }) =>
            notices.map((notice) => (
              <Notice key={notice.id} id={notice.id} label={editor("problemLabel")}>
                {notice.text} {editor("problemEffect")}
              </Notice>
            )),
          )}
        </div>
      ) : null}
    </section>
  );
}
