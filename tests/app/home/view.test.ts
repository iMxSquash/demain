import { describe, expect, it } from "vitest";

import { accountRows, isLongAmount, upcomingPreview } from "../../../src/app/home/view";
import type { HomeAccountFigures } from "../../../src/domain/home-figures";

const account = (id: number, over: Partial<HomeAccountFigures> = {}): HomeAccountFigures => ({
  id,
  name: `Account ${id}`,
  kind: "savings",
  currency: "EUR",
  balanceToday: 1_000,
  plannedMonthEnd: 2_000,
  ceiling: 10_000,
  overflowTargetName: null,
  ...over,
});

describe("accountRows", () => {
  it("describes each account by its type", () => {
    const rows = accountRows(
      [
        account(1, { kind: "checking", ceiling: null }),
        account(2),
        account(3, { overflowTargetName: "Savings A" }),
        account(4),
        account(5, { ceiling: null }),
        account(6, { kind: "other", ceiling: null }),
      ],
      [
        { accountId: 1, fill: null },
        { accountId: 2, fill: { percent: 37, isFull: false } },
        { accountId: 3, fill: { percent: 100, isFull: true } },
        { accountId: 4, fill: { percent: 100, isFull: true } },
        { accountId: 5, fill: null },
        { accountId: 6, fill: null },
      ],
    );

    expect(rows.map(({ detail }) => detail)).toEqual([
      { kind: "monthEnd", amount: 2_000 },
      { kind: "ceiling", ceiling: 10_000, percent: 37 },
      { kind: "full", target: "Savings A" },
      { kind: "full", target: null },
      { kind: "noCeiling" },
      { kind: "monthEnd", amount: 2_000 },
    ]);
  });

  it("gives a meter to savings with a ceiling only", () => {
    const fill = { percent: 10, isFull: false };
    const rows = accountRows(
      [account(1, { kind: "checking" }), account(2)],
      [
        { accountId: 1, fill },
        { accountId: 2, fill },
      ],
    );

    expect(rows.map((row) => row.fill)).toEqual([null, fill]);
    expect(rows[0]!.detail.kind).toBe("monthEnd");
  });
});

describe("isLongAmount", () => {
  it("takes the small size from 12 characters", () => {
    expect(isLongAmount("17 743,67 €")).toBe(false);
    expect(isLongAmount("114 353,94 €")).toBe(true);
    expect(isLongAmount("CHF 114,353.94")).toBe(true);
  });
});

describe("the upcoming rows of Overview", () => {
  it("keeps five rows at most and counts the rest", () => {
    expect(upcomingPreview([1, 2, 3, 4, 5])).toEqual({ rows: [1, 2, 3, 4, 5], more: 0 });
    expect(upcomingPreview([1, 2, 3, 4, 5, 6, 7])).toEqual({ rows: [1, 2, 3, 4, 5], more: 2 });
    expect(upcomingPreview([])).toEqual({ rows: [], more: 0 });
  });
});
