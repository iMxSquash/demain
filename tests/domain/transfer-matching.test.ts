import { describe, expect, it } from "vitest";

import {
  findRecordedSides,
  findTransferMatches,
  transferCertainty,
  type TransferSide,
} from "../../src/domain/transfer-matching";

const REFERENCE = "1234567890123";
const OTHER_REFERENCE = "9876543210987";

/** The money that arrives, in the file. */
function row(overrides: Partial<TransferSide> = {}): TransferSide {
  return {
    id: 1,
    accountId: 2,
    currency: "EUR",
    date: "2026-01-05",
    amount: 20_000,
    reference: REFERENCE,
    paymentMode: "transfer",
    ...overrides,
  };
}

/** The money that left the other account, already recorded. */
function stored(overrides: Partial<TransferSide> = {}): TransferSide {
  return row({ id: 100, accountId: 1, amount: -20_000, ...overrides });
}

describe("transferCertainty", () => {
  it.each([
    ["the same day", "2026-01-05", "certain"],
    ["3 days later", "2026-01-08", "certain"],
    ["3 days earlier", "2026-01-02", "certain"],
    ["4 days later", "2026-01-09", null],
    ["4 days earlier", "2026-01-01", null],
  ])("with the same reference, %s", (_name, date, expected) => {
    expect(transferCertainty(row(), stored({ date }))).toBe(expected);
  });

  it("is null with two different references, whatever else agrees", () => {
    expect(transferCertainty(row(), stored({ reference: OTHER_REFERENCE }))).toBeNull();
  });

  it.each([
    ["on one side", REFERENCE],
    ["on both sides", null],
  ])("is possible on the same day only when the reference is missing %s", (_name, reference) => {
    const other = stored({ reference: null });

    expect(transferCertainty(row({ reference }), other)).toBe("possible");
    expect(transferCertainty(row({ reference, date: "2026-01-06" }), other)).toBeNull();
  });

  it.each([
    ["the same account", { accountId: 2 }],
    ["another currency", { currency: "USD" }],
    ["another amount", { amount: -20_001 }],
    ["the same sign", { amount: 20_000 }],
    ["a card payment", { paymentMode: "card" }],
    ["a direct debit", { paymentMode: "direct_debit" }],
  ] satisfies [string, Partial<TransferSide>][])("is null with %s", (_name, overrides) => {
    expect(transferCertainty(row(), stored(overrides))).toBeNull();
    expect(transferCertainty(stored(overrides), row())).toBeNull();
  });
});

describe("findTransferMatches", () => {
  it("proposes the only certain candidate", () => {
    const other = stored();

    expect(findTransferMatches([row()], [other])).toEqual([
      { rowId: 1, certainty: "certain", candidates: [other], proposed: other },
    ]);
  });

  it("gives each month of a standing order its own movement", () => {
    const rows = [row({ id: 1 }), row({ id: 2, date: "2026-02-05" })];
    const january = stored({ id: 100 });
    const february = stored({ id: 101, date: "2026-02-04" });

    const matches = findTransferMatches(rows, [february, january]);

    expect(matches.map(({ rowId, proposed }) => [rowId, proposed?.id])).toEqual([
      [1, 100],
      [2, 101],
    ]);
  });

  it("offers a possible candidate without proposing it", () => {
    const other = stored({ reference: null });

    expect(findTransferMatches([row()], [other])).toEqual([
      { rowId: 1, certainty: "possible", candidates: [other], proposed: null },
    ]);
  });

  it("lets the user choose between two certain candidates, the closest date first", () => {
    const far = stored({ id: 100, date: "2026-01-07" });
    const near = stored({ id: 101, date: "2026-01-04" });

    expect(findTransferMatches([row()], [far, near])).toEqual([
      { rowId: 1, certainty: "certain", candidates: [near, far], proposed: null },
    ]);
  });

  it("does not choose between two stored movements alike", () => {
    const [match] = findTransferMatches([row()], [stored({ id: 100 }), stored({ id: 101 })]);

    expect(match?.candidates).toHaveLength(2);
    expect(match?.proposed).toBeNull();
  });

  it("proposes nothing when one stored movement answers for two rows", () => {
    const matches = findTransferMatches([row({ id: 1 }), row({ id: 2 })], [stored()]);

    expect(matches.map(({ rowId, proposed }) => [rowId, proposed])).toEqual([
      [1, null],
      [2, null],
    ]);
  });

  it("does not offer the certain candidate of a row as a possible one of another", () => {
    const rows = [row({ id: 1, reference: null }), row({ id: 2 })];

    expect(findTransferMatches(rows, [stored()]).map(({ rowId }) => rowId)).toEqual([2]);
  });

  it("offers only the certain candidates of a row that has one", () => {
    const [match] = findTransferMatches(
      [row()],
      [stored({ id: 100, reference: null }), stored({ id: 101 })],
    );

    expect(match?.candidates.map(({ id }) => id)).toEqual([101]);
  });

  it("leaves out a row without a candidate", () => {
    expect(findTransferMatches([row()], [stored({ amount: -1 })])).toEqual([]);
  });
});

describe("findRecordedSides", () => {
  const leg = (overrides: Partial<TransferSide> = {}) => row({ id: 100, ...overrides });
  const recorded = (rows: TransferSide[], legs: TransferSide[]) => [
    ...findRecordedSides(rows, legs),
  ];

  it.each([
    ["the same reference 3 days apart", { date: "2026-01-08" }, true],
    ["the same reference 4 days apart", { date: "2026-01-09" }, false],
    ["another reference", { reference: OTHER_REFERENCE }, false],
    ["no reference on the same day", { reference: null }, true],
    ["no reference on another day", { reference: null, date: "2026-01-06" }, false],
    ["the opposite amount", { amount: -20_000 }, false],
    ["another account", { accountId: 3 }, false],
  ] satisfies [string, Partial<TransferSide>, boolean][])(
    "compares a row with a leg that has %s",
    (_name, overrides, expected) => {
      expect(recorded([row()], [leg(overrides)])).toEqual(expected ? [1] : []);
    },
  );

  it("lets one leg answer for one row only", () => {
    expect(recorded([row({ id: 1 }), row({ id: 2 })], [leg()])).toEqual([1]);
  });

  it("settles the reference before the day", () => {
    const rows = [row({ id: 1, reference: null }), row({ id: 2, date: "2026-01-07" })];

    expect(recorded(rows, [leg()])).toEqual([2]);
  });

  it("gives a leg to the row of the closest date", () => {
    const rows = [row({ id: 1, date: "2026-01-03" }), row({ id: 2 })];

    expect(recorded(rows, [leg()])).toEqual([2]);
  });

  it("never takes a card payment for a transfer", () => {
    const rows = [row({ id: 1, reference: null, paymentMode: "card" }), row({ id: 2 })];

    expect(recorded(rows, [leg({ reference: null })])).toEqual([2]);
  });
});
