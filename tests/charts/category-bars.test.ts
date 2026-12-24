import { createElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  CategoryBars,
  CategoryTable,
  type CategoryBarsProps,
} from "../../src/charts/category-bars";
import { AmountsProvider } from "../../src/components/amount";
import {
  buildCategoryRows,
  type CategorySimulation,
} from "../../src/charts/category-bars-geometry";

const HOUSING = 1;
const TRANSPORT = 2;
const FAMILY = 3;
const FOOD = 4;
const LEISURE = 5;
const UTILITIES = 6;
const TELECOM = 7;

const NAMES: Record<number, string> = {
  [HOUSING]: "Housing",
  [TRANSPORT]: "Transport",
  [FAMILY]: "Family",
  [FOOD]: "Food",
  [LEISURE]: "Leisure",
  [UTILITIES]: "Utilities",
  [TELECOM]: "Telecom",
};

// The synthetic figures of DESIGN.md section 20, sorted as `expensesByCategory` returns them.
function simulation(id: string, label: string, transport: number, leisure: number) {
  const expenses = [
    { categoryId: HOUSING, amount: 1_612_800 },
    { categoryId: TRANSPORT, amount: transport },
    { categoryId: FAMILY, amount: 1_152_000 },
    { categoryId: FOOD, amount: 992_000 },
    { categoryId: LEISURE, amount: leisure },
    { categoryId: null, amount: 231_000 },
    { categoryId: UTILITIES, amount: 180_000 },
    { categoryId: TELECOM, amount: 93_552 },
  ].sort((a, b) => b.amount - a.amount);
  return { id, label, expenses };
}

const SIMULATIONS: CategorySimulation[] = [
  simulation("s0", "Constant pace", 494_400, 947_976),
  simulation("s1", "Music yearly", 494_400, 950_979),
  simulation("s2", "Buy a car", 1_243_782, 947_976),
  simulation("s3", "Save more", 494_400, 786_989),
];

const TEXT = {
  uncategorized: "Uncategorized",
  other: "Other",
  group: "{name}, expenses by category, estimate",
  caption: "Expenses by category, data table",
  category: "Category",
};

const props = (simulations = SIMULATIONS): CategoryBarsProps => ({
  simulations,
  categoryNames: NAMES,
  currency: "EUR",
  locale: "en",
  text: TEXT,
});

describe("buildCategoryRows", () => {
  it("categories share one order across simulations, by the largest amount in any of them", () => {
    const rows = buildCategoryRows(SIMULATIONS);

    // Transport comes second: Buy a car spends 12,437.82 there, more than any simulation on Family.
    expect(rows.map((row) => row.categoryIds)).toEqual([
      [HOUSING],
      [TRANSPORT],
      [FAMILY],
      [FOOD],
      [LEISURE],
      [null],
      [UTILITIES, TELECOM],
    ]);
    expect(rows[1]?.amounts).toEqual([494_400, 494_400, 1_243_782, 494_400]);
  });

  it("a tie in the order goes by category id, uncategorized last", () => {
    const rows = buildCategoryRows([
      { id: "a", label: "A", expenses: [{ categoryId: null, amount: 500 }] },
      {
        id: "b",
        label: "B",
        expenses: [
          { categoryId: FOOD, amount: 500 },
          { categoryId: HOUSING, amount: 500 },
        ],
      },
    ]);

    expect(rows.map((row) => row.categoryIds)).toEqual([[HOUSING], [FOOD], [null]]);
  });

  it("keeps 6 categories then Other, which names the rest", () => {
    const rows = buildCategoryRows(SIMULATIONS);

    expect(rows).toHaveLength(7);
    expect(rows.slice(0, 6).every((row) => !row.isOther)).toBe(true);
    expect(rows[6]).toMatchObject({
      isOther: true,
      categoryIds: [UTILITIES, TELECOM],
      amounts: [273_552, 273_552, 273_552, 273_552],
    });
  });

  it("a category missing from a simulation is a zero row there, so the rows line up", () => {
    const rows = buildCategoryRows([
      { id: "a", label: "A", expenses: [{ categoryId: FOOD, amount: 900 }] },
      {
        id: "b",
        label: "B",
        expenses: [
          { categoryId: TRANSPORT, amount: 2_000 },
          { categoryId: FOOD, amount: 900 },
        ],
      },
    ]);

    expect(rows.map((row) => row.amounts)).toEqual([
      [0, 2_000],
      [900, 900],
    ]);
    expect(rows.some((row) => row.isOther)).toBe(false);
  });

  it("names a seventh category rather than an Other of one", () => {
    const seven = SIMULATIONS.map((entry) => ({
      ...entry,
      expenses: entry.expenses.filter((row) => row.categoryId !== TELECOM),
    }));

    const rows = buildCategoryRows(seven);

    expect(rows.map((row) => row.isOther)).not.toContain(true);
    expect(rows[6]?.categoryIds).toEqual([UTILITIES]);
  });

  it("all bars share one scale", () => {
    const rows = buildCategoryRows(SIMULATIONS);

    // The largest amount of every row and simulation fills the bar column.
    expect(rows[0]?.widths).toEqual([100, 100, 100, 100]);
    // 494,400 / 1,612,800 and 1,243,782 / 1,612,800, to a tenth of a percent.
    expect(rows[1]?.widths).toEqual([30.7, 30.7, 77.1, 30.7]);
    expect(rows[6]?.widths).toEqual([17, 17, 17, 17]);
  });

  it("an Other larger than any category sets the scale", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      categoryId: index + 1,
      amount: 1_000 - index,
    }));

    const rows = buildCategoryRows([
      { id: "a", label: "A", expenses: many },
      { id: "b", label: "B", expenses: [] },
    ]);

    expect(rows[6]?.isOther).toBe(true);
    expect(rows[6]?.widths).toEqual([100, 0]);
  });

  it("no expense at all draws empty bars", () => {
    const rows = buildCategoryRows([
      { id: "a", label: "A", expenses: [{ categoryId: FOOD, amount: 0 }] },
      { id: "b", label: "B", expenses: [] },
    ]);

    expect(rows).toEqual([
      {
        key: `category-${FOOD}`,
        categoryIds: [FOOD],
        isOther: false,
        amounts: [0, 0],
        widths: [0, 0],
      },
    ]);
  });

  it("refuses 0 or 5 simulations, a shared id, a category twice or an amount that is not minor units", () => {
    const entry = (id: string, amount = 100, categoryId: number | null = FOOD) => ({
      id,
      label: id,
      expenses: [{ categoryId, amount }],
    });

    expect(() => buildCategoryRows([])).toThrow(RangeError);
    expect(() => buildCategoryRows(["a", "b", "c", "d", "e"].map((id) => entry(id)))).toThrow(
      RangeError,
    );
    expect(() => buildCategoryRows([entry("a"), entry("a")])).toThrow(RangeError);
    expect(() =>
      buildCategoryRows([
        { id: "a", label: "a", expenses: [entry("a").expenses[0]!, entry("a").expenses[0]!] },
      ]),
    ).toThrow(RangeError);
    expect(() => buildCategoryRows([entry("a", 1.5)])).toThrow(RangeError);
    expect(() => buildCategoryRows([entry("a", -1)])).toThrow(RangeError);
  });
});

/** Renders an element with amounts hidden, as the root layout does when the cookie says so. */
function renderHidden(element: ReactElement): string {
  // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
  return renderToString(createElement(AmountsProvider, { hidden: true, children: element }));
}

describe("Hide amounts", () => {
  const HIDDEN = /<span data-amount="" class="amount-hidden" aria-hidden="true">/g;

  it("hides every figure of the category table", () => {
    const markup = renderHidden(createElement(CategoryTable, props()));
    const cells = markup.slice(markup.indexOf("<tbody")).match(/<td[^>]*>.*?<\/td>/g) ?? [];

    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) expect(cell).toMatch(HIDDEN);
  });

  it("hides the figure of every bar, the invisible widest one left as is", () => {
    const markup = renderHidden(createElement(CategoryBars, props()));
    const bars = markup.match(/<li /g) ?? [];

    expect(bars.length).toBeGreaterThan(0);
    expect(markup.match(HIDDEN)).toHaveLength(bars.length);
  });
});

describe("CategoryBars", () => {
  const markup = renderToString(createElement(CategoryBars, props()));
  const groups = markup.match(/<[^>]*role="group"[^>]*>/g) ?? [];

  it("every simulation has its own labelled group in the dashed frame of an estimate", () => {
    expect(groups).toHaveLength(4);
    for (const name of ["Constant pace", "Music yearly", "Buy a car", "Save more"]) {
      expect(markup).toContain(`aria-label="${name}, expenses by category, estimate"`);
    }
    expect(groups.every((group) => group.includes("border-dashed"))).toBe(true);
    expect(markup).not.toContain(">Estimate<");
    expect(markup).not.toContain("holo");
  });

  it("every group draws the same seven rows, in the common order, on one scale", () => {
    const names = [...markup.matchAll(/data-category-name[^>]*>([^<]*)</g)].map((m) => m[1]);
    const row = ["Housing", "Transport", "Family", "Food", "Leisure", "Uncategorized", "Other"];

    expect(names).toEqual([...row, ...row, ...row, ...row]);
    expect(markup).toContain('width="77.1%"');
    // The content security policy refuses style attributes from the server.
    expect(markup).not.toContain("style=");
    expect(markup).toContain("\u2212€12,437.82");
  });

  it("every amount column reserves the widest amount of every block, so bar tracks match", () => {
    const ghosts = markup.match(/<span aria-hidden="true" class="invisible[^"]*">[^<]*</g) ?? [];

    // 4 blocks of 7 rows, each holding a hidden copy of the widest amount of the chart.
    expect(ghosts).toHaveLength(28);
    expect(ghosts.every((ghost) => ghost.endsWith(">\u2212€16,128.00<"))).toBe(true);
  });

  it("refuses a category without a name", () => {
    const unnamed = { ...props(), categoryNames: { [HOUSING]: "Housing" } };

    expect(() => renderToString(createElement(CategoryBars, unnamed))).toThrow(RangeError);
  });
});

describe("CategoryTable", () => {
  it("the table has the same rows", () => {
    const markup = renderToString(createElement(CategoryTable, props()));
    const headers = [...markup.matchAll(/<th scope="row"[^>]*>(.*?)<\/th>/g)].map((m) =>
      m[1]
        ?.replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
    const columns = [...markup.matchAll(/<th scope="col"[^>]*>(.*?)<\/th>/g)].map((m) => m[1]);

    expect(columns).toEqual([
      "Category",
      "Constant pace",
      "Music yearly",
      "Buy a car",
      "Save more",
    ]);
    expect(headers).toEqual([
      "Housing",
      "Transport",
      "Family",
      "Food",
      "Leisure",
      "Uncategorized",
      "Other : Utilities, Telecom",
    ]);
    expect(markup.match(/<td[^>]*>/g)).toHaveLength(28);
    expect(markup).toContain("\u2212€9,509.79");
    expect(markup).toContain('aria-label="Expenses by category, data table"');
  });

  it("a zero is written without a sign", () => {
    const markup = renderToString(
      createElement(
        CategoryTable,
        props([
          { id: "a", label: "A", expenses: [{ categoryId: FOOD, amount: 900 }] },
          { id: "b", label: "B", expenses: [] },
        ]),
      ),
    );

    expect(markup).toContain(">€0.00<");
    expect(markup).not.toMatch(/[-\u2212]€0\.00/);
  });
});
