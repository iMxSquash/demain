import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { archiveAccount, createAccount } from "../../src/ledger/accounts";
import { saveExchangeRate } from "../../src/ledger/exchange-rates";
import { getHomeFigures } from "../../src/ledger/home-figures";
import { cancelPlannedItem, createPlannedItem } from "../../src/ledger/planned-items";
import { linkTransactionToOccurrence } from "../../src/ledger/planned-matching";
import { createTransaction, createTransfer } from "../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../src/storage/database";

const TODAY = "2026-03-12";
const OPENED = "2026-01-01";

describe("Home figures read from the database", () => {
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

  it("reads accounts, transactions, planned items and rates", () => {
    const savings = createAccount(db, {
      name: "Savings",
      kind: "savings",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 50_000,
      depositCeiling: 1_000_000,
    });
    const checking = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 100_000,
      overflowAccountId: savings.id,
    });
    const dollars = createAccount(db, {
      name: "Dollars",
      kind: "checking",
      currency: "USD",
      openingDate: OPENED,
      openingBalance: 20_000,
    });
    const closed = createAccount(db, {
      name: "Closed",
      kind: "checking",
      currency: "EUR",
      openingDate: OPENED,
      openingBalance: 0,
    });
    archiveAccount(db, closed.id, TODAY);
    saveExchangeRate(db, { date: "2026-01-01", base: "USD", quote: "EUR", rate: "0.5" });

    createTransfer(db, {
      sourceId: checking.id,
      destinationId: savings.id,
      amount: 10_000,
      date: "2026-03-02",
      label: "SAVE",
    });
    createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-26",
      amount: -5_000,
      kind: "expense",
      label: "BOOKED AHEAD",
    });
    const rent = createPlannedItem(db, {
      name: "Rent",
      kind: "expense",
      accountId: checking.id,
      startDate: "2026-03-01",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -30_000,
    });
    const paid = createTransaction(db, {
      accountId: checking.id,
      date: "2026-03-05",
      amount: -30_000,
      kind: "expense",
      label: "RENT",
    });
    db.transaction((tx) =>
      linkTransactionToOccurrence(tx, {
        transactionId: paid.id,
        plannedItemId: rent.id,
        nominalDate: "2026-03-05",
      }),
    );
    createPlannedItem(db, {
      name: "Phone",
      kind: "expense",
      accountId: checking.id,
      startDate: "2026-03-01",
      repetition: { kind: "monthly_on_day", day: 20 },
      amount: -2_000,
    });
    const gym = createPlannedItem(db, {
      name: "Gym",
      kind: "expense",
      accountId: checking.id,
      startDate: "2026-03-01",
      repetition: { kind: "monthly_on_day", day: 15 },
      amount: -4_000,
    });
    cancelPlannedItem(db, gym.id);

    const figures = getHomeFigures(db, TODAY);

    // Checking: 100 000 - 10 000 - 30 000 = 60 000 today, then -2 000 on the 20th and -5 000 on the 26th.
    expect(figures).toEqual({
      availableToday: 60_000 + 60_000 + 10_000,
      plannedMonthEnd: 53_000 + 60_000 + 10_000,
      lowestCheckingPoint: { amount: 53_000 + 10_000, date: "2026-03-26" },
      referenceCurrency: "EUR",
      unconvertedCurrencies: [],
      accounts: [
        {
          id: savings.id,
          name: "Savings",
          kind: "savings",
          currency: "EUR",
          balanceToday: 60_000,
          plannedMonthEnd: 60_000,
          ceiling: 1_000_000,
          overflowTargetName: null,
        },
        {
          id: checking.id,
          name: "Checking",
          kind: "checking",
          currency: "EUR",
          balanceToday: 60_000,
          plannedMonthEnd: 53_000,
          ceiling: null,
          overflowTargetName: "Savings",
        },
        {
          id: dollars.id,
          name: "Dollars",
          kind: "checking",
          currency: "USD",
          balanceToday: 20_000,
          plannedMonthEnd: 20_000,
          ceiling: null,
          overflowTargetName: null,
        },
      ],
    });
  });
});
