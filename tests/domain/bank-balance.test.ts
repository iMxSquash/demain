import { describe, expect, it } from "vitest";

import {
  balanceAboveTable,
  NO_BALANCES,
  openingOfFirstStatement,
  readBankBalance,
  statementGap,
} from "../../src/domain/bank-balance";

describe("readBankBalance", () => {
  it("reads the date and the amount as the bank writes them", () => {
    expect(readBankBalance({ date: "11/06/2026", amount: "1.512,35" }, "EUR")).toEqual({
      date: "2026-06-11",
      amount: 151_235,
    });
    expect(readBankBalance({ date: "11/06/2026", amount: "-12,50" }, "EUR")?.amount).toBe(-1_250);
  });

  it("gives nothing for a balance that is missing or cannot be read", () => {
    expect(readBankBalance(null, "EUR")).toBeNull();
    expect(readBankBalance({ date: "soon", amount: "1,00" }, "EUR")).toBeNull();
    expect(readBankBalance({ date: "11/06/2026", amount: "n/a" }, "EUR")).toBeNull();
  });
});

describe("balanceAboveTable", () => {
  it("reads the amount right after a date, not the number of rows", () => {
    const above = ["00000000000", "01/06/2026", "30/06/2026", "4", "30/06/2026", "79.92 EUR"];
    expect(balanceAboveTable([above], "EUR")).toEqual({ date: "2026-06-30", amount: 7_992 });
  });

  it("reads the cells of a workbook, whose amounts carry no currency", () => {
    const above = ["2026-06-01", "2026-06-30", "4", "2026-06-30", "1240.5"];
    expect(balanceAboveTable([above], "EUR")).toEqual({ date: "2026-06-30", amount: 124_050 });
  });

  it("gives nothing without an amount, or for another currency", () => {
    expect(balanceAboveTable([["01/06/2026", "30/06/2026", "4"]], "EUR")).toBeNull();
    expect(balanceAboveTable([["30/06/2026", "79.92 USD"]], "EUR")).toBeNull();
    expect(balanceAboveTable([], "EUR")).toBeNull();
  });
});

describe("statementGap", () => {
  const balances = {
    opening: { date: "2026-06-11", amount: 51_235 },
    closing: { date: "2026-07-10", amount: 157_285 },
  };

  it("is zero when the movements lead from one balance to the other", () => {
    expect(statementGap(balances, [-23_950, 130_000])).toBe(0);
  });

  it("is what a missing movement would hold", () => {
    expect(statementGap(balances, [130_000])).toBe(-23_950);
  });

  it("is unknown without the two balances", () => {
    expect(statementGap({ ...balances, opening: null }, [1])).toBeNull();
  });
});

describe("openingOfFirstStatement", () => {
  const file = (firstDate: string | null, opening: [date: string, amount: number] | null) => ({
    firstDate,
    balances: {
      ...NO_BALANCES,
      opening: opening === null ? null : { date: opening[0], amount: opening[1] },
    },
    isRecorded: true,
  });
  const february = file("2025-02-12", ["2025-02-10", 50_000]);
  const march = file("2025-03-12", ["2025-03-10", 47_000]);

  it("takes the balance of the earliest file, whatever the order given", () => {
    expect(openingOfFirstStatement([march, february])).toEqual({
      fileIndex: 1,
      balance: { date: "2025-02-10", amount: 50_000 },
      openingDate: "2025-02-10",
    });
  });

  it("takes the first given when two files start on the same day", () => {
    const twin = file("2025-02-12", ["2025-02-11", 1]);

    expect(openingOfFirstStatement([february, twin])?.fileIndex).toBe(0);
  });

  it("never takes the balance of a later file when the earliest writes none", () => {
    expect(openingOfFirstStatement([file("2025-02-12", null), march])).toBeNull();
  });

  it("opens the account on the first movement when it is before the balance", () => {
    const opening = openingOfFirstStatement([file("2025-02-08", ["2025-02-10", 50_000])]);

    expect(opening).toMatchObject({ balance: { date: "2025-02-10" }, openingDate: "2025-02-08" });
  });

  it("ignores a file left out and a file without a date", () => {
    const leftOut = { ...february, isRecorded: false };

    expect(openingOfFirstStatement([leftOut, file(null, ["2025-01-01", 9]), march])).toMatchObject({
      fileIndex: 2,
      balance: { amount: 47_000 },
    });
    expect(openingOfFirstStatement([leftOut])).toBeNull();
  });

  it.each([0, -12_345])("returns a balance of %i", (amount) => {
    expect(
      openingOfFirstStatement([file("2025-02-12", ["2025-02-10", amount])])?.balance.amount,
    ).toBe(amount);
  });
});
