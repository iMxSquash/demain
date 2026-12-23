import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createElement } from "react";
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
import { TextWithAmounts } from "../../../src/components/amount";
import { SimulationChart } from "../../../src/charts/simulation-chart";
import { lastCompleteMonth } from "../../../src/domain/synthesis";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { addModification, createScenario } from "../../../src/ledger/scenarios";
import { getComparison } from "../../../src/ledger/simulation";
import { getMonthlySynthesis } from "../../../src/ledger/synthesis";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

const TODAY = "2026-12-07";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }) }));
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

  it("asks for no draft yet when only the horizon is chosen", () => {
    const parsed = parseCompareQuery({ h: "24" }, TODAY, scenarios);

    expect(parsed.errors).toEqual([]);
    expect(parsed.request).toBeNull();
    expect(parsed.form.h).toBe("24");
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
          finalBalances: null,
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

  it("ends each row with the final balance it has, said with its date", () => {
    const markup = render({
      finalBalances: { date: "2027-12-31", amounts: { reference: "€10.00", "12": "−€5.00" } },
    });

    expect(markup.match(/Final balance on Dec 31, 2027:/g)).toHaveLength(2);
    const rows = markup.match(/<li[^>]*>.*?<\/li>/g)!;
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/Constant pace.*Reference.*<span data-amount="">€10\.00<\/span>/);
    expect(rows[1]).toMatch(/Save more/);
    expect(rows[1]).not.toContain("data-amount");
    expect(rows[2]).toMatch(/Music yearly.*<span data-amount="">−€5\.00<\/span>/);
  });

  it("draws the line of a compared simulation only", () => {
    const rows = render().match(/<li[^>]*>.*?<\/li>/g)!;

    expect(rows.map((row) => row.includes("<line"))).toEqual([true, false, true]);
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

  async function renderCompare(query: Record<string, string | string[]>): Promise<string> {
    return renderPage(await ComparePage({ searchParams: Promise.resolve(query) }), [
      CompareForm,
      SimulationChart,
      BarChart,
      TextWithAmounts,
    ]);
  }

  /** The markup of the table region with this name. */
  function region(html: string, label: string): string {
    const start = html.indexOf(`aria-label="${label}"`);
    expect(start).toBeGreaterThan(-1);
    return html.slice(start, html.indexOf("</table>", start));
  }

  const query = () => ({ s: [String(ids.sofa), String(ids.nothing)], h: "12" });

  it("the comparison shows the four diagrams, each with its table", async () => {
    const html = await renderCompare(query());

    const headings = [
      ["h2", "What to compare"],
      ["h2", "Charts"],
      ["h3", "Month-end balances"],
      ["h3", "Income and expenses per month"],
      ["h3", "Expenses by category"],
      ["h2", "Indicators"],
    ].map(([tag, heading]) => html.search(new RegExp(`<${tag}[^>]*>${heading}</${tag}>`)));
    expect(headings.every((index) => index > -1)).toBe(true);
    expect(headings).toEqual([...headings].sort((a, b) => a - b));
    for (const label of [
      "Data table, Checking",
      "Data table, Savings",
      "Indicators table",
      "Data table, income and expenses",
      "Data table, expenses by category",
    ])
      expect(region(html, label)).toContain("<table");
    expect(html).toContain("<summary");
    expect(html.match(/<details/g)).toHaveLength(4);
    for (const [id, name] of [
      [ids.sofa, "Buy a sofa"],
      [ids.nothing, "Nothing yet"],
    ] as const)
      expect(html).toMatch(
        new RegExp(
          `<a aria-label="Validate ${name}"[^>]*href="/simulations/${id}/validate">Validate</a>`,
        ),
      );
  });

  it("keeps the ids that links and the focus use, once each", async () => {
    const html = await renderCompare(query());

    for (const id of [
      "compare-form-heading",
      "compare-end",
      "compare-at",
      "compare-balances",
      "compare-indicators",
      "compare-income-expenses",
      "compare-income-expenses-heading",
      "compare-categories",
    ])
      expect(html.split(` id="${id}"`)).toHaveLength(2);
  });

  it("shows one diagram at a time, the balances first or the one a link chose", async () => {
    const checked = (html: string) =>
      [...html.matchAll(/<input[^>]*name="(compare-[a-z]+)" checked="" value="([a-z-]+)"/g)].map(
        ([, name, value]) => `${name}=${value}`,
      );

    expect(checked(await renderCompare(query()))).toEqual([
      "compare-view=balances",
      "compare-account=checking",
    ]);
    expect(checked(await renderCompare({ ...query(), bars: "all" }))).toEqual([
      "compare-view=income-expenses",
      "compare-account=checking",
    ]);
  });

  it("says the estimates in words for assistive technology, without a visible tag", async () => {
    const html = await renderCompare(query());

    expect(html).toContain("The months after today are estimates.");
    expect(html).toContain("Estimated indicators from Dec 7, 2026 to Dec 31, 2027");
    expect(html).not.toMatch(/>Estimate<\/(span|p|div)>/);
    expect(html).not.toContain("Up to today");
  });

  it("gives a final balance to every simulation, a draft that is not compared included", async () => {
    const amounts = (html: string) => {
      const form = html.slice(html.indexOf("<form"), html.indexOf("</form>"));
      return [...form.matchAll(/data-amount="">([^<]*)</g)].map(([, amount]) => amount);
    };
    const all = ["€4,000.00", "€4,000.00", "€3,500.00"];

    expect(amounts(await renderCompare(query()))).toEqual(all);
    expect(amounts(await renderCompare({ s: String(ids.sofa), h: "12" }))).toEqual(all);
    expect(amounts(await renderCompare({}))).toEqual(all);
    expect(amounts(await renderCompare({ s: String(ids.sofa), h: "5" }))).toEqual([]);
  });

  it("asks for a choice, without a diagram, before anything is chosen", async () => {
    const html = await renderCompare({});

    expect(html).toContain("Choose 1 to 3 drafts and a horizon to see the comparison.");
    expect(html).not.toContain('<h2 id="compare-charts"');
    expect(html).not.toContain("Error:");
  });

  it("the tables list every simulation of the comparison", async () => {
    const html = await renderCompare({ ...query(), bars: String(ids.sofa) });

    for (const label of ["Data table, income and expenses", "Data table, expenses by category"]) {
      const table = region(html, label);
      for (const name of ["Constant pace", "Buy a sofa", "Nothing yet"])
        expect(table).toContain(`>${name}</th>`);
    }
    expect(region(html, "Data table, expenses by category")).toContain("Home");
  });

  it("shows the simulation chosen in the selector alone, keeping the comparison", async () => {
    const html = await renderCompare({ ...query(), bars: String(ids.sofa) });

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
    const html = await renderCompare({ ...query(), bars: "999" });

    expect(html).toContain("Income above zero, expenses below.");
    expect(html).toMatch(
      /<a aria-current="true"[^>]*href="[^"]*h=12&amp;bars=all#compare-income-expenses"/,
    );
  });
});
