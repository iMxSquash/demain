import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Link from "next/link";
import {
  createElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { CompareForm } from "../../../src/app/simulations/compare/compare-form";
import ComparePage from "../../../src/app/simulations/compare/page";
import {
  compareErrorText,
  parseCompareQuery,
  type CompareScenario,
} from "../../../src/app/simulations/compare/query";
import {
  barsHref,
  categorySimulations,
  comparisonChartData,
  costWords,
  goalSources,
  incomeExpenseChartData,
  shownBars,
  unplacedByAccount,
} from "../../../src/app/simulations/compare/view";
import { BarChart } from "../../../src/charts/bar-chart";
import { Amount } from "../../../src/components/amount";
import { SimulationChart } from "../../../src/charts/simulation-chart";
import { lastCompleteMonth } from "../../../src/domain/synthesis";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { addModification, createScenario } from "../../../src/ledger/scenarios";
import { getComparison } from "../../../src/ledger/simulation";
import { getMonthlySynthesis } from "../../../src/ledger/synthesis";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";

const TODAY = "2026-12-07";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

const t = createTranslator({
  locale: "en",
  messages: en,
  namespace: "simulations.compare",
  onError: (error) => {
    throw error;
  },
});

function draft(id: number, name: string): CompareScenario {
  return { id, name, status: "draft" };
}

const month = (key: string) => ({ key, label: key, tickLabel: key });
const money = (minorUnits: number) => String(minorUnits);

describe("the comparison query", () => {
  const scenarios: CompareScenario[] = [
    draft(18, "Save more"),
    draft(15, "Buy a car"),
    draft(12, "Music yearly"),
    { id: 9, name: "Phone plan switch", status: "validated" },
  ];

  it("shows the form alone, without an error, before anything is submitted", () => {
    const parsed = parseCompareQuery({}, TODAY, scenarios);

    expect(parsed.errors).toEqual([]);
    expect(parsed.request).toBeNull();
    expect(parsed.form).toEqual({ scenarioIds: [], h: "12", end: "", at: "" });
  });

  it("refuses a custom end beyond 10 years in text and keeps the form", () => {
    const parsed = parseCompareQuery(
      { s: "12", h: "custom", end: "2036-12-08", at: "" },
      TODAY,
      scenarios,
    );

    expect(parsed.request).toBeNull();
    expect(parsed.form).toEqual({ scenarioIds: [12], h: "custom", end: "2036-12-08", at: "" });
    expect(parsed.errors.map((error) => compareErrorText(error, t, "en"))).toEqual([
      "choose an end date from Jan 7, 2027 to Dec 7, 2036.",
    ]);
  });

  it("refuses a validated scenario in the query", () => {
    const parsed = parseCompareQuery({ s: ["12", "9"], h: "12" }, TODAY, scenarios);

    expect(parsed.request).toBeNull();
    expect(parsed.form.scenarioIds).toEqual([12]);
    expect(parsed.errors.map((error) => compareErrorText(error, t, "en"))).toEqual([
      "Phone plan switch is not a draft, so it cannot be compared.",
    ]);
  });

  it("refuses an id that is not a whole number or that no scenario has", () => {
    for (const s of ["abc", "1.5", "-3", "0", "404"]) {
      const parsed = parseCompareQuery({ s, h: "12" }, TODAY, scenarios);

      expect(parsed.request).toBeNull();
      expect(parsed.errors.map((error) => compareErrorText(error, t, "en"))).toEqual([
        "this scenario does not exist. Choose the drafts again.",
      ]);
    }
  });

  it("refuses no draft and more than three drafts once the form is submitted", () => {
    for (const s of [[], ["18", "15", "12", "20"]]) {
      const parsed = parseCompareQuery({ s, h: "12" }, TODAY, [...scenarios, draft(20, "Fourth")]);

      expect(parsed.request).toBeNull();
      expect(parsed.errors.map((error) => compareErrorText(error, t, "en"))).toEqual([
        "choose 1 to 3 drafts.",
      ]);
    }
  });

  it("compares a scenario repeated in the query once", () => {
    const parsed = parseCompareQuery({ s: ["12", "12", "15"] }, TODAY, scenarios);

    expect(parsed.errors).toEqual([]);
    expect(parsed.request?.scenarioIds).toEqual([15, 12]);
  });

  it("orders the drafts as the form lists them, newest first", () => {
    const parsed = parseCompareQuery({ s: ["12", "18"], h: "6" }, TODAY, scenarios);

    expect(parsed.request).toEqual({
      scenarioIds: [18, 12],
      choice: { kind: "months", months: 6 },
    });
  });

  it("treats the empty end and savings date the form sends as absent", () => {
    const parsed = parseCompareQuery({ s: "12", h: "24", end: "", at: "" }, TODAY, scenarios);

    expect(parsed.errors).toEqual([]);
    expect(parsed.request).toEqual({
      scenarioIds: [12],
      choice: { kind: "months", months: 24 },
    });
  });

  it("refuses a savings date outside the horizon on its field, without moving it", () => {
    const parsed = parseCompareQuery({ s: "12", h: "6", at: "2027-12-31" }, TODAY, scenarios);

    expect(parsed.request).toBeNull();
    expect(parsed.form.at).toBe("2027-12-31");
    expect(parsed.errors).toMatchObject([{ field: "at" }]);
    expect(parsed.errors.map((error) => compareErrorText(error, t, "en"))).toEqual([
      "choose a date from Dec 7, 2026 to Jun 30, 2027, inside the horizon.",
    ]);
  });

  it("refuses a savings date that is not a calendar date", () => {
    const parsed = parseCompareQuery({ s: "12", at: "2027-02-30" }, TODAY, scenarios);

    expect(parsed.request).toBeNull();
    expect(parsed.errors).toMatchObject([{ field: "at" }]);
  });

  it("passes a savings date inside the horizon", () => {
    const parsed = parseCompareQuery({ s: "12", at: "2027-06-30" }, TODAY, scenarios);

    expect(parsed.request).toEqual({
      scenarioIds: [12],
      choice: { kind: "months", months: 12 },
      savingsDate: "2027-06-30",
    });
  });
});

function seed(db: AppDatabase) {
  const checking = createAccount(db, {
    name: "Current account",
    kind: "checking",
    currency: "EUR",
    openingDate: "2026-09-01",
    openingBalance: 300_000,
  }).id;
  createAccount(db, {
    name: "Savings A",
    kind: "savings",
    currency: "EUR",
    openingDate: "2026-09-01",
    openingBalance: 100_000,
  });
  const home = createCategory(db, { name: "Home" }).id;
  const sofa = createScenario(db, "Buy a sofa", "2026-12-01").id;
  addModification(db, sofa, {
    type: "one_off_purchase",
    label: "Sofa",
    parameters: { accountId: checking, date: "2027-01-10", amount: 50_000, categoryId: home },
  });
  const nothing = createScenario(db, "Nothing yet", "2026-12-02").id;
  return { sofa, nothing };
}

describe("the comparison over the ledger", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("compares the reference with two scenarios over 24 months", () => {
    const { sofa, nothing } = seed(db);
    const rows: CompareScenario[] = [draft(nothing, "Nothing yet"), draft(sofa, "Buy a sofa")];
    const parsed = parseCompareQuery({ s: [String(sofa), String(nothing)], h: "24" }, TODAY, rows);
    expect(parsed.errors).toEqual([]);
    const comparison = getComparison(db, { ...parsed.request!, today: TODAY });
    const realMonths = getMonthlySynthesis(db, {
      referenceCurrency: "EUR",
      throughMonth: lastCompleteMonth(TODAY),
    });

    const checking = comparisonChartData(realMonths, comparison, "checking", {
      reference: "Constant pace",
      month,
      money,
    });
    const savings = comparisonChartData(realMonths, comparison, "savings", {
      reference: "Constant pace",
      month,
      money,
    });

    // September to November are real; December 2026 to December 2028 are simulated.
    expect(checking.todayIndex).toBe(3);
    expect(checking.months.map(({ key }) => key).slice(0, 5)).toEqual([
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    expect(checking.months).toHaveLength(3 + 25);
    expect(checking.real.values).toEqual([300_000, 300_000, 300_000]);
    expect(checking.simulations.map(({ id, label }) => [id, label])).toEqual([
      ["reference", "Constant pace"],
      [String(nothing), "Nothing yet"],
      [String(sofa), "Buy a sofa"],
    ]);
    const [reference, same, bought] = checking.simulations;
    expect(bought!.values.at(-1)).toBe(reference!.values.at(-1)! - 50_000);
    expect(same!.values).toEqual(reference!.values);
    expect(savings.simulations[0]!.values.at(-1)).toBe(100_000);
    expect(costWords(comparison.simulations[2]!)).toEqual({ kind: "more", amount: 50_000 });
  });

  it("shows the total cost of the reference as zero", () => {
    const { sofa, nothing } = seed(db);
    const comparison = getComparison(db, {
      scenarioIds: [nothing, sofa],
      choice: { kind: "months", months: 12 },
      today: TODAY,
    });
    const [reference, same] = comparison.simulations;

    expect(reference!.totalCost).toBe(0);
    expect(costWords(reference!)).toEqual({ kind: "reference" });
    expect(costWords(same!)).toEqual({ kind: "same", amount: 0 });
    expect(t("cost.same")).toBe("costs the same");
    expect(t("cost.more", { amount: "€30.03" })).toBe("costs €30.03 more");
    expect(t("cost.less", { amount: "€1,609.87" })).toBe("costs €1,609.87 less");
  });

  it("draws the simulations alone when no month is complete yet", () => {
    createAccount(db, {
      name: "Current account",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-12-01",
      openingBalance: 100_000,
    });
    const id = createScenario(db, "Empty", "2026-12-02").id;
    const comparison = getComparison(db, {
      scenarioIds: [id],
      choice: { kind: "months", months: 6 },
      today: TODAY,
    });
    const realMonths = getMonthlySynthesis(db, {
      referenceCurrency: "EUR",
      throughMonth: lastCompleteMonth(TODAY),
    });

    const data = comparisonChartData(realMonths, comparison, "checking", {
      reference: "Constant pace",
      month,
      money,
    });

    expect(realMonths).toEqual([]);
    expect(data.todayIndex).toBe(0);
    expect(data.months[0]!.key).toBe("2026-12");
    expect(data.real.values).toEqual([]);
  });
});

describe("the unplaced surplus of savings goals", () => {
  it("sums what each goal left in its source account, one line per account", () => {
    const modifications = [
      { id: 1, sourceAccountId: 4 },
      { id: 2, sourceAccountId: 7 },
      { id: 3, sourceAccountId: 4 },
    ];
    const goals = [
      { modificationId: 1, unplacedTotal: 1_000 },
      { modificationId: 2, unplacedTotal: 0 },
      { modificationId: 3, unplacedTotal: 2_500 },
    ];

    expect(unplacedByAccount(goals, modifications)).toEqual([{ accountId: 4, amount: 3_500 }]);
  });
});

describe("the source accounts of savings goals", () => {
  it("reads every savings goal, a child of a life event included, and nothing else", () => {
    const goal = (id: number, sourceAccountId: unknown) => ({
      id,
      type: "savings_goal",
      parameters: { sourceAccountId },
    });

    expect(
      goalSources([
        goal(1, 4),
        { id: 2, type: "life_event", parameters: {} },
        goal(3, 7),
        goal(5, "not a number"),
        { id: 6, type: "savings_goal", parameters: null },
      ]),
    ).toEqual([
      { id: 1, sourceAccountId: 4 },
      { id: 3, sourceAccountId: 7 },
    ]);
  });
});

describe("the comparison form", () => {
  function render(props: Partial<Parameters<typeof CompareForm>[0]> = {}): string {
    return renderToStaticMarkup(
      // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
      createElement(NextIntlClientProvider, {
        locale: "en",
        timeZone: "UTC",
        messages: en,
        children: createElement(CompareForm, {
          today: TODAY,
          drafts: [
            { id: 18, name: "Save more" },
            { id: 12, name: "Music yearly" },
          ],
          values: { scenarioIds: [12], h: "12", end: "", at: "" },
          errors: {},
          ...props,
        }),
      }),
    );
  }

  it("works without JavaScript (GET form)", () => {
    const markup = render();

    expect(markup).toMatch(/<form[^>]*action="\/simulations\/compare"/);
    expect(markup).toMatch(/<form[^>]*method="get"/);
    expect(markup).toMatch(/<form[^>]*novalidate/i);
    expect(markup).toMatch(/<input[^>]*type="checkbox"[^>]*name="s" checked="" value="12"/);
    expect(markup).toMatch(/<input[^>]*type="checkbox"[^>]*name="s" value="18"/);
    for (const value of ["6", "12", "24", "custom"])
      expect(markup).toMatch(new RegExp(`name="h" (checked="" )?value="${value}"`));
    // The custom end is always in the page: CSS shows it when "Custom" is checked.
    expect(markup).toMatch(/type="date"[^>]*name="end"|name="end"[^>]*type="date"/);
    expect(markup).toMatch(/min="2027-01-07"/);
    expect(markup).toMatch(/max="2036-12-07"/);
    expect(markup).toMatch(/name="at"/);
    expect(markup).toMatch(/<button[^>]*type="submit"[^>]*>.*Update comparison/);
    expect(markup).not.toContain("required");
  });

  it("keeps a refused value and its error in text", () => {
    const markup = render({
      values: { scenarioIds: [12], h: "custom", end: "2036-12-08", at: "" },
      errors: { end: "choose an end date from 7 Jan 2027 to 7 Dec 2036." },
    });

    expect(markup).toContain('value="2036-12-08"');
    expect(markup).toContain('name="h" checked="" value="custom"');
    expect(markup).toContain("Error: choose an end date from 7 Jan 2027 to 7 Dec 2036.");
  });

  it("leaves every draft choosable without JavaScript, where the server counts them", () => {
    const markup = render({
      drafts: [1, 2, 3, 4].map((id) => ({ id, name: `Draft ${id}` })),
      values: { scenarioIds: [1, 2, 3], h: "12", end: "", at: "" },
    });

    expect(markup).not.toContain('disabled=""');
  });
});

describe("the comparison texts", () => {
  it.each([
    ["en", en],
    ["fr", fr],
  ] as const)("every key exists in English and in French: %s", (locale, messages) => {
    const tr = createTranslator({
      locale,
      messages,
      namespace: "simulations.compare",
      onError: (error) => {
        throw error;
      },
    });
    const keys = Object.keys(en.simulations.compare);

    expect(Object.keys(messages.simulations.compare)).toEqual(keys);
    expect(tr("metaTitle")).toBeTruthy();
    expect(tr("cost.more", { amount: "1" })).toBeTruthy();
  });
});

describe("the diagrams 2 and 3 of the comparison", () => {
  it("signs income and expenses, from today's month, for every simulation", () => {
    const data = incomeExpenseChartData(
      {
        simulations: [
          {
            scenarioId: null,
            name: null,
            incomeAndExpenses: [
              { month: "2026-12", income: 0, expenses: 1_000 },
              { month: "2027-01", income: 2_000, expenses: 0 },
            ],
          },
          {
            scenarioId: 4,
            name: "Sofa",
            incomeAndExpenses: [
              { month: "2026-12", income: 5, expenses: 0 },
              { month: "2027-01", income: 0, expenses: 7 },
            ],
          },
        ],
      },
      { reference: "Constant pace", month, money },
    );

    expect(data.months.map(({ key }) => key)).toEqual(["2026-12", "2027-01"]);
    expect(data.simulations.map(({ id, label }) => [id, label])).toEqual([
      ["reference", "Constant pace"],
      ["4", "Sofa"],
    ]);
    expect(data.simulations[0]).toMatchObject({
      income: [0, 2_000],
      expenses: [1_000, 0],
      incomeLabels: ["0", "+2000"],
      expenseLabels: ["-1000", "0"],
    });
  });

  it("names every simulation of the category blocks", () => {
    const expenses = [{ categoryId: null, amount: 3 }];

    expect(
      categorySimulations(
        {
          simulations: [
            { scenarioId: null, name: null, categoryExpenses: expenses },
            { scenarioId: 4, name: "Sofa", categoryExpenses: [] },
          ],
        },
        "Constant pace",
      ),
    ).toEqual([
      { id: "reference", label: "Constant pace", expenses },
      { id: "4", label: "Sofa", expenses: [] },
    ]);
  });

  it("shows a compared simulation alone, and every simulation for any other value", () => {
    const simulations = [{ scenarioId: null }, { scenarioId: 4 }];

    expect(shownBars("4", simulations)).toBe("4");
    expect(shownBars("reference", simulations)).toBe("reference");
    expect(shownBars(["4", "reference"], simulations)).toBe("4");
    for (const value of [undefined, "", "9", "abc"])
      expect(shownBars(value, simulations)).toBeUndefined();
  });

  it("keeps the comparison in the link of each simulation shown", () => {
    const form = { scenarioIds: [18, 12], h: "custom", end: "2027-06-30", at: "2027-03-01" };

    expect(barsHref(form, "12")).toBe(
      "/simulations/compare?s=18&s=12&h=custom&end=2027-06-30&at=2027-03-01&bars=12#compare-income-expenses",
    );
    expect(barsHref({ ...form, h: "12", end: "", at: "" }, undefined)).toBe(
      "/simulations/compare?s=18&s=12&h=12#compare-income-expenses",
    );
  });
});

type AnyComponent = (props: Record<string, unknown>) => ReactNode | Promise<ReactNode>;

// A client component with hooks cannot be called as a function by `resolve`: React renders it.
const RENDERED_BY_REACT: readonly unknown[] = [
  CompareForm,
  SimulationChart,
  BarChart,
  Link,
  Amount,
];

/** Server components are async: resolve them down to plain elements before rendering to a string. */
async function resolve(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map(resolve));
  if (!isValidElement(node)) return node;
  const element = node as ReactElement<{ children?: ReactNode }>;
  if (typeof element.type === "function" && !RENDERED_BY_REACT.includes(element.type)) {
    return resolve(await (element.type as AnyComponent)(element.props));
  }
  const children = element.props.children;
  if (children === undefined) return element;
  const resolved = await resolve(children);
  // Spread, so React reads the children as written and asks no key of them.
  return createElement(
    element.type,
    { ...element.props, key: element.key },
    ...(Array.isArray(resolved) ? resolved : [resolved]),
  );
}

describe("the comparison page", () => {
  let dataDir: string;
  let ids: { sofa: number; nothing: number };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    ids = seed(db);
    db.$client.close();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  async function renderPage(query: Record<string, string | string[]>): Promise<string> {
    const page = await resolve(await ComparePage({ searchParams: Promise.resolve(query) }));
    return renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale: "en", timeZone: "UTC", messages: loadMessages("en") } as ComponentProps<
          typeof NextIntlClientProvider
        >,
        page,
      ),
    );
  }

  /** The markup of the table region with this name. */
  function region(html: string, label: string): string {
    const start = html.indexOf(`aria-label="${label}"`);
    expect(start).toBeGreaterThan(-1);
    return html.slice(start, html.indexOf("</table>", start));
  }

  const query = () => ({ s: [String(ids.sofa), String(ids.nothing)], h: "12" });

  it("the comparison shows the four diagrams, each with its table", async () => {
    const html = await renderPage(query());

    const headings = [
      "Month-end balances",
      "Indicators",
      "Income and expenses per month",
      "Expenses by category",
      "Validate a draft",
    ].map((heading) => html.search(new RegExp(`<h2[^>]*>${heading}</h2>`)));
    expect(headings.every((index) => index > -1)).toBe(true);
    expect(headings).toEqual([...headings].sort((a, b) => a - b));
    for (const label of [
      "Data table, Checking",
      "Data table, Savings",
      "Indicators table",
      "Income and expenses per month in EUR, one column group per simulation",
      "Expenses by category, data table",
    ])
      expect(region(html, label)).toContain("<table");
    expect(html).toContain("<summary");
    expect(html.match(/<details/g)).toHaveLength(4);
    for (const [id, name] of [
      [ids.sofa, "Buy a sofa"],
      [ids.nothing, "Nothing yet"],
    ] as const)
      expect(html).toContain(`href="/simulations/${id}/validate">Validate ${name}</a>`);
  });

  it("the tables list every simulation of the comparison", async () => {
    const html = await renderPage({ ...query(), bars: String(ids.sofa) });

    for (const label of [
      "Income and expenses per month in EUR, one column group per simulation",
      "Expenses by category, data table",
    ]) {
      const table = region(html, label);
      for (const name of ["Constant pace", "Buy a sofa", "Nothing yet"])
        expect(table).toContain(`>${name}</th>`);
    }
    expect(region(html, "Expenses by category, data table")).toContain("Home");
  });

  it("shows the simulation chosen in the selector alone, keeping the comparison", async () => {
    const html = await renderPage({ ...query(), bars: String(ids.sofa) });

    expect(html).toContain(
      "Income above zero, filled. Expenses below zero, hatched. A tick: the same month in the constant pace.",
    );
    expect(html).toMatch(
      new RegExp(
        `<a aria-current="true"[^>]*href="/simulations/compare\\?s=${ids.nothing}&amp;s=${ids.sofa}&amp;h=12&amp;bars=${ids.sofa}#compare-income-expenses"`,
      ),
    );
  });

  it("shows every simulation for a bars value that is not compared", async () => {
    const html = await renderPage({ ...query(), bars: "999" });

    expect(html).toContain("Income above zero, expenses below.");
    expect(html).toMatch(/<a aria-current="true"[^>]*href="[^"]*h=12#compare-income-expenses"/);
  });
});
