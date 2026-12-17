import { describe, expect, it } from "vitest";

import { barSegments, isToCategorize } from "../../../src/app/dashboard/view";

describe("the bar of the outflows by category", () => {
  it("draws one segment per row, as wide as its amount and not as its rounded share", () => {
    expect(
      barSegments([
        {
          kind: "category",
          categoryId: 1,
          name: "Housing",
          colorKey: "peach",
          amount: -62_500,
          share: 63,
        },
        { kind: "uncategorized", amount: -25_000, share: 25 },
        { kind: "other", amount: -12_500, share: 12 },
      ]),
    ).toEqual([
      { x: "0%", width: "62.5%", colorKey: "peach" },
      { x: "62.5%", width: "25%", colorKey: "neutral" },
      { x: "87.5%", width: "12.5%", colorKey: "neutral" },
    ]);
  });

  it("is empty without an outflow", () => {
    expect(barSegments([])).toEqual([]);
  });
});

describe("a recent transaction to categorize", () => {
  it("has no category and is not a transfer", () => {
    const category = { id: 1, name: "Car", colorKey: "neutral" } as const;

    expect(isToCategorize({ category: null, isTransfer: false })).toBe(true);
    expect(isToCategorize({ category: null, isTransfer: true })).toBe(false);
    expect(isToCategorize({ category, isTransfer: false })).toBe(false);
  });
});
