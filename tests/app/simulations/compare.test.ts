import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { CompareForm } from "../../../src/app/simulations/compare/compare-form";
import {
  compareErrorText,
  parseCompareQuery,
  type CompareScenario,
} from "../../../src/app/simulations/compare/query";
import {
  comparisonChartData,
  costWords,
  goalSources,
  unplacedByAccount,
} from "../../../src/app/simulations/compare/view";
import { lastCompleteMonth } from "../../../src/domain/synthesis";
import { createAccount } from "../../../src/ledger/accounts";
import { addModification, createScenario } from "../../../src/ledger/scenarios";
import { getComparison } from "../../../src/ledger/simulation";
import { getMonthlySynthesis } from "../../../src/ledger/synthesis";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../../src/storage/database";

const TODAY = "2026-12-07";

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

  function seed() {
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
    const sofa = createScenario(db, "Buy a sofa", "2026-12-01").id;
    addModification(db, sofa, {
      type: "one_off_purchase",
      label: "Sofa",
      parameters: { accountId: checking, date: "2027-01-10", amount: 50_000, categoryId: null },
    });
    const nothing = createScenario(db, "Nothing yet", "2026-12-02").id;
    return { sofa, nothing };
  }

  it("compares the reference with two scenarios over 24 months", () => {
    const { sofa, nothing } = seed();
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
    const { sofa, nothing } = seed();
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
