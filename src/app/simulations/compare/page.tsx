import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { cache, Fragment, Suspense, type ReactNode } from "react";

import { BarChart } from "../../../charts/bar-chart";
import type { BarChartData } from "../../../charts/bar-chart-types";
import { BarTable } from "../../../charts/bar-table";
import { CategoryBars, CategoryTable } from "../../../charts/category-bars";
import type { CategorySimulation } from "../../../charts/category-bars-geometry";
import { LineSample } from "../../../charts/line-sample";
import { SimulationChart } from "../../../charts/simulation-chart";
import { SimulationTable } from "../../../charts/trajectory-table";
import type { SimulationData } from "../../../charts/trajectory-types";
import { Amount, TextWithAmounts } from "../../../components/amount";
import { BackLink } from "../../../components/back-link";
import { buttonClass } from "../../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { CHIP_HOVER_CLASS, CHIP_PILL_CLASS } from "../../../components/chip";
import { DataTable, EmptyState } from "../../../components/data-display";
import { Disclosure } from "../../../components/disclosure";
import { Notice } from "../../../components/notice";
import { Page } from "../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../components/page-header";
import { PageSection } from "../../../components/page-section";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../../components/skeleton";
import { SplitColumns } from "../../../components/split-columns";
import { horizonRange, parseHorizon } from "../../../domain/horizon";
import { formatDisplayAmount } from "../../../domain/money";
import { MAX_COMPARED_SCENARIOS, type Comparison } from "../../../domain/simulation-comparison";
import {
  formatCalendarDate,
  formatDayMonth,
  formatMonth,
  formatShortMonth,
  todayIn,
} from "../../../i18n/dates";
import { requireSession } from "../../auth/session";
import { FIELD_LABEL_CLASS } from "../../form-field";
import { readChartMonths } from "../../real-chart-data";
import { flattenRows, modificationRows } from "../[id]/scenario-view";
import { readComparison, readScenarioPage, readScenarioRows, type ScenarioPageData } from "../data";
import { validatePath } from "../scenario-name";
import styles from "./charts-card.module.css";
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
  EVERY_SIMULATION,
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
// These cells hold sentences and stacks: they wrap and grow, unlike those of the other tables.
const CELL_CLASS = "h-auto! py-3 align-top! whitespace-normal!";
// The row headers stay in view when the table scrolls sideways on a phone (DESIGN.md 20).
const ROW_HEADER_CLASS = `${CELL_CLASS} sticky left-0 z-10 min-w-45 bg-surface pr-3 text-left`;

type Translator = Awaited<ReturnType<typeof getTranslations<"simulations.compare">>>;

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<CompareQuery>;
}) {
  const t = await getTranslations("simulations.compare");

  return (
    <Page width="wide">
      <PageHeader
        title={t("title")}
        back={<BackLink href="/simulations">{t("back")}</BackLink>}
        isCompact
      >
        <Suspense fallback={<SkeletonLine className="w-72 max-w-full" />}>
          <Introduction searchParams={searchParams} />
        </Suspense>
      </PageHeader>
      <Suspense fallback={<CompareLoading />}>
        <Compare searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

/** The cards keep their place while the comparison is evaluated (DESIGN.md section 25). */
function CompareLoading() {
  const loading = useTranslations("loading");
  const t = useTranslations("simulations.compare");

  return (
    <SkeletonRegion label={loading("table")}>
      <SplitColumns
        rail={
          <PageSection id="compare-form-heading" heading={t("form.heading")} card>
            <SkeletonBlock className="block h-112 rounded-control" />
          </PageSection>
        }
      >
        <PageSection id="compare-charts" heading={t("charts.heading")} card>
          <SkeletonBlock className="block h-112 rounded-control" />
        </PageSection>
        <PageSection id="compare-indicators" heading={t("indicators.heading")} card>
          <SkeletonBlock className="block h-80 rounded-control" />
        </PageSection>
      </SplitColumns>
    </SkeletonRegion>
  );
}

/** What the title row, the rail and the diagrams share, read once per request. */
const loadCompare = cache(async (searchParams: Promise<CompareQuery>) => {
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
  const parsed = parseCompareQuery(query, today, scenarios);
  const errors: Partial<Record<CompareErrorField, string>> = {};
  for (const error of parsed.errors) errors[error.field] ??= compareErrorText(error, t, locale);
  const { request } = parsed;
  const [result, pages]: [
    Awaited<ReturnType<typeof readComparison>> | null,
    (ScenarioPageData | null)[],
  ] =
    request === null
      ? [null, []]
      : await Promise.all([
          readComparison({ ...request, today }),
          Promise.all(request.scenarioIds.map((id) => readScenarioPage(id))),
        ]);
  // A scenario deleted or validated since the list was read: refused, never half drawn.
  if (result?.ok === false) errors.scenarios = feedback(result.error.key, result.error.values);
  else if (pages.some((page) => page === null)) errors.scenarios = feedback("scenarioMissing");

  return {
    t,
    locale,
    today,
    drafts,
    form: parsed.form,
    bars: query.bars,
    errors,
    comparison: result?.ok && errors.scenarios === undefined ? result.comparison : null,
    categoryNames: result?.ok ? result.categoryNames : {},
    pages: pages.filter((page) => page !== null),
  };
});

type CompareData = Awaited<ReturnType<typeof loadCompare>>;

async function Introduction({ searchParams }: { searchParams: Promise<CompareQuery> }) {
  const { comparison, t, locale } = await loadCompare(searchParams);
  if (comparison === null) return null;
  const { from, to } = comparison.range;

  return (
    <p className={INTRO_CLASS}>
      {t("summary", {
        count: comparison.simulations.length - 1,
        from: formatCalendarDate(from, locale),
        to: formatCalendarDate(to, locale),
      })}
    </p>
  );
}

/**
 * The final balance of the reference and of every draft, ticked or not, so the rail says what a
 * draft changes before it is compared. Those the comparison leaves out are compared apart, as many
 * at a time as a comparison holds; a refused group has no balance.
 */
async function loadFinalBalances({ comparison, drafts, form, today }: CompareData) {
  const compared = comparison?.simulations ?? [];
  const horizon = parseHorizon({ h: form.h, end: form.end === "" ? undefined : form.end }, today);
  if (!horizon.ok) return null;
  const others = drafts
    .map(({ id }) => id)
    .filter((id) => compared.every(({ scenarioId }) => scenarioId !== id));
  const groups = Array.from(
    { length: Math.ceil(others.length / MAX_COMPARED_SCENARIOS) },
    (_, index) =>
      others.slice(index * MAX_COMPARED_SCENARIOS, (index + 1) * MAX_COMPARED_SCENARIOS),
  );
  const results = await Promise.all(
    groups.map((scenarioIds) => readComparison({ scenarioIds, choice: horizon.choice, today })),
  );
  return {
    date: horizonRange(horizon.choice, today).to,
    simulations: [
      ...compared,
      ...results.flatMap((result) => (result.ok ? result.comparison.simulations : [])),
    ],
  };
}

async function Compare({ searchParams }: { searchParams: Promise<CompareQuery> }) {
  const data = await loadCompare(searchParams);
  const { t, locale, today, drafts, errors, comparison, pages } = data;
  if (drafts.length === 0) {
    return (
      <div className={SURFACE_CARD_CLASS}>
        <EmptyState action={{ href: "/simulations", label: t("emptyAction") }}>
          {t("empty")}
        </EmptyState>
      </div>
    );
  }

  const [chart, balances] = await Promise.all([readChartMonths(today), loadFinalBalances(data)]);
  const { months: realMonths, referenceCurrency } = chart;
  const date = (value: string) => formatCalendarDate(value, locale);
  const format = {
    reference: t("form.reference"),
    month: (key: string) => ({
      key,
      label: formatMonth(key, locale),
      tickLabel: formatShortMonth(key, locale),
    }),
    money: (minorUnits: number) => formatDisplayAmount(minorUnits, referenceCurrency, locale),
  };
  const bars = Array.isArray(data.bars) ? data.bars[0] : data.bars;

  // One tree with and without a comparison: the form keeps its state and the focus.
  return (
    <>
      {comparison === null ? null : (
        <MissingRates
          comparison={comparison}
          pages={pages}
          referenceCurrency={referenceCurrency}
          t={t}
          locale={locale}
        />
      )}
      <SplitColumns
        rail={
          <PageSection id="compare-form-heading" heading={t("form.heading")} card>
            <CompareForm
              today={today}
              drafts={drafts.map(({ id, name }) => ({ id, name }))}
              values={data.form}
              bars={bars}
              finalBalances={
                balances === null
                  ? null
                  : {
                      date: balances.date,
                      amounts: Object.fromEntries(
                        balances.simulations.map((simulation) => [
                          simulationKey(simulation),
                          format.money(simulation.indicators.finalBalance),
                        ]),
                      ),
                    }
              }
              errors={errors}
            />
          </PageSection>
        }
      >
        {comparison === null ? (
          <div className={SURFACE_CARD_CLASS}>
            <EmptyState>{t("chooseFirst")}</EmptyState>
          </div>
        ) : (
          <>
            <Charts
              isBarsFirst={bars !== undefined}
              balances={
                <Balances
                  data={KINDS.map((kind) =>
                    comparisonChartData(realMonths, comparison, kind, format),
                  )}
                  currency={referenceCurrency}
                  locale={locale}
                />
              }
              incomeExpenses={
                <IncomeExpenses
                  data={incomeExpenseChartData(comparison, format)}
                  shownId={shownBars(bars, comparison.simulations)}
                  form={data.form}
                  firstMonthNote={formatDayMonth(today, locale)}
                  currency={referenceCurrency}
                  locale={locale}
                />
              }
              categories={
                <Categories
                  simulations={categorySimulations(comparison, format.reference)}
                  categoryNames={data.categoryNames}
                  from={date(comparison.range.from)}
                  to={date(comparison.range.to)}
                  currency={referenceCurrency}
                  locale={locale}
                />
              }
            />
            <Indicators
              comparison={comparison}
              pages={pages}
              currency={referenceCurrency}
              locale={locale}
            />
          </>
        )}
      </SplitColumns>
    </>
  );
}

/** Native radios in the segmented control: the stylesheet reads the one checked. */
function Segments({
  name,
  label,
  options,
  value,
  className,
}: {
  name: string;
  label: string;
  options: readonly { value: string; label: string }[];
  /** The one checked first. */
  value: string;
  className: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`segmented [--segment-height:var(--target-min)] [&_label]:px-2 @min-[640px]:[&_label]:px-3 [&_label]:text-center [&_label]:leading-5 ${className}`}
    >
      {options.map((option) => (
        <label key={option.value}>
          <input
            type="radio"
            name={name}
            value={option.value}
            defaultChecked={option.value === value}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/** Diagrams 1 to 3 in one card, one at a time (DESIGN.md section 29). */
async function Charts({
  isBarsFirst,
  balances,
  incomeExpenses,
  categories,
}: {
  /** A link of "Simulation shown" opened without JavaScript comes back to diagram 2. */
  isBarsFirst: boolean;
  balances: ReactNode;
  incomeExpenses: ReactNode;
  categories: ReactNode;
}) {
  const t = await getTranslations("simulations.compare.charts");

  return (
    <PageSection
      id="compare-charts"
      heading={t("heading")}
      card
      control={
        <Segments
          name="compare-view"
          label={t("heading")}
          options={[
            { value: "balances", label: t("balances") },
            { value: "income-expenses", label: t("incomeExpenses") },
            { value: "categories", label: t("categories") },
          ]}
          value={isBarsFirst ? "income-expenses" : "balances"}
          className="[--n:3]"
        />
      }
    >
      <div className={styles.balances}>{balances}</div>
      <div id={INCOME_EXPENSES_ID} className={styles.incomeExpenses}>
        {incomeExpenses}
      </div>
      <div className={styles.categories}>{categories}</div>
    </PageSection>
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

/** Diagram 1: Checking or Savings, each with its data table in a closed Disclosure. */
async function Balances({
  data,
  currency,
  locale,
}: {
  data: SimulationData[];
  currency: string;
  locale: string;
}) {
  const [t, charts, c, kinds] = await Promise.all([
    getTranslations("simulations.compare.balances"),
    getTranslations("simulations.compare.charts"),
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
    estimateNote: c("estimateNote"),
    legend: c("legend"),
    zoomIn: c("zoomIn"),
    zoomOut: c("zoomOut"),
    showAll: c("showAll"),
    zoomGroup: c.raw("zoomGroup") as string,
    range: c.raw("range") as string,
    showing: c.raw("showing") as string,
  };

  return (
    <>
      <h3 id="compare-balances" className="sr-only">
        {t("heading")}
      </h3>
      <Segments
        name="compare-account"
        label={charts("accounts")}
        options={KINDS.map((kind) => ({ value: kind, label: t(kind) }))}
        value="checking"
        className="[--n:2]"
      />
      {KINDS.map((kind, index) => {
        const kindData = data[index];
        if (kindData === undefined) return null;
        const name = t(kind);
        return (
          <div key={kind} className={`${styles.account ?? ""} ${styles[kind] ?? ""}`}>
            <SimulationChart
              {...kindData}
              account={kind}
              label={t("chartLabel", { kind: name })}
              hint={c("hint")}
              currency={currency}
              locale={locale}
              text={chartText}
            />
            <Disclosure summary={t("tableSummary", { kind: name })}>
              <SimulationTable
                {...kindData}
                text={{
                  ...kindText,
                  caption: t("tableCaption", { kind: kinds(kind).toLowerCase(), currency }),
                  regionLabel: t("tableSummary", { kind: name }),
                  month: c("columns.month"),
                  kind: c("columns.kind"),
                }}
              />
            </Disclosure>
          </div>
        );
      })}
    </>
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
    <>
      <h3 id={`${INCOME_EXPENSES_ID}-heading`} className="sr-only">
        {bars("title")}
      </h3>
      <p id={`${INCOME_EXPENSES_ID}-shown`} className={`mb-3 ${FIELD_LABEL_CLASS}`}>
        {t("shown")}
      </p>
      <nav aria-labelledby={`${INCOME_EXPENSES_ID}-shown`} className="mb-4 flex flex-wrap gap-2">
        {choices.map(({ id, label }) => {
          const isChosen = id === shownId;
          return (
            <Link
              key={id ?? ""}
              href={barsHref(form, id ?? EVERY_SIMULATION)}
              replace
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
            estimateNote: c("estimateNote"),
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
              regionLabel: t("tableSummary"),
              month: c("columns.month"),
              income: bars("income"),
              expenses: bars("expenses"),
            }}
          />
        </Disclosure>
      </div>
    </>
  );
}

/** Diagram 3: one block per simulation, then the same rows in a data table. */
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
  const [t, categories] = await Promise.all([
    getTranslations("simulations.compare.categories"),
    getTranslations("categoryChart"),
  ]);
  const props = {
    simulations,
    categoryNames,
    currency,
    locale,
    text: {
      uncategorized: categories("uncategorized"),
      other: categories("other"),
      group: categories.raw("group") as string,
      caption: t("tableCaption", { currency }),
      regionLabel: t("tableSummary"),
      category: categories("category"),
    },
  };

  return (
    <>
      <h3 id="compare-categories" className="sr-only">
        {categories("title")}
      </h3>
      <p className="mb-4 max-w-[60ch] text-text-muted">{categories("intro", { from, to })}</p>
      <div className="flex flex-col gap-2">
        <CategoryBars {...props} />
        <Disclosure summary={t("tableSummary")}>
          <CategoryTable {...props} />
        </Disclosure>
      </div>
    </>
  );
}

interface ProblemNotice {
  id: string;
  text: string;
}

const noticeId = (simulation: string, modificationId: number, index: number) =>
  `problem-${simulation}-${modificationId}-${index}`;

/** Diagram 4 (D10): one column per simulation, in the order of the curves, then "Validate": validating comes after comparing (journey 5). */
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
  const [t, editor, simulationsText] = await Promise.all([
    getTranslations("simulations.compare"),
    getTranslations("simulations.editor"),
    getTranslations("simulations"),
  ]);
  // An amount never breaks after its minus sign.
  const money = (minorUnits: number) => (
    <span className="whitespace-nowrap">
      <Amount>{formatDisplayAmount(minorUnits, currency, locale)}</Amount>
    </span>
  );
  const currencies = [
    ...new Set([currency, ...(pages[0]?.accounts ?? []).map((account) => account.currency)]),
  ];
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
        amount: formatDisplayAmount(amount, account?.currency ?? currency, locale),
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
    <tr>
      <th scope="row" className={ROW_HEADER_CLASS}>
        {label}
        {detail === null ? null : (
          <span className="block text-caption font-regular text-text-muted">{detail}</span>
        )}
      </th>
      {columns.map((column) => (
        <td key={column.key} className={`${CELL_CLASS} min-w-32 text-right tabular-nums`}>
          {cell(column)}
        </td>
      ))}
    </tr>
  );

  return (
    <PageSection id="compare-indicators" heading={t("indicators.heading")} card>
      <DataTable
        caption={t("indicators.caption", { from: date(range.from), to: date(range.to) })}
        regionLabel={t("indicators.regionLabel")}
        hideCaption
      >
        <thead>
          <tr>
            <td className={ROW_HEADER_CLASS} />
            {columns.map(({ key, simulation, name }, position) => (
              <th key={key} scope="col" className={`${CELL_CLASS} text-right`}>
                <span className="flex flex-col items-end gap-1">
                  <LineSample position={position} />
                  <span className="wrap-anywhere text-text">{name}</span>
                  <span>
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
              <TextWithAmounts
                text={t(`cost.${words.kind}`, {
                  amount: formatDisplayAmount(words.amount, currency, locale),
                })}
                currency={currency}
              />
            );
          })}
          {hasUnplaced
            ? row(t("indicators.unplaced"), null, ({ unplaced }) =>
                unplaced.length === 0
                  ? none
                  : unplaced.map((text) => (
                      <span key={text} className="block">
                        <TextWithAmounts text={text} currency={currencies} />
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
          {row(simulationsText("validateAction"), null, ({ simulation, name }) =>
            simulation.scenarioId === null ? (
              <span className="text-text-muted">{t("indicators.reference")}</span>
            ) : (
              <Link
                href={validatePath(simulation.scenarioId)}
                aria-label={simulationsText("validateLabel", { name })}
                className={buttonClass("secondary")}
              >
                {simulationsText("validateAction")}
              </Link>
            ),
          )}
        </tbody>
      </DataTable>
      {hasProblems ? (
        <div className="flex flex-col gap-2">
          {columns.flatMap(({ notices }) =>
            notices.map((notice) => (
              <Notice key={notice.id} id={notice.id} label={editor("problemLabel")}>
                <TextWithAmounts text={notice.text} currency={currencies} />{" "}
                {editor("problemEffect")}
              </Notice>
            )),
          )}
        </div>
      ) : null}
    </PageSection>
  );
}
