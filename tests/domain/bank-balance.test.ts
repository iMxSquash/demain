import { describe, expect, it } from "vitest";

import { balanceAboveTable, readBankBalance, statementGap } from "../../src/domain/bank-balance";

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
