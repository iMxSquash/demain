import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadTransactionsAction } from "../../../src/app/transactions/actions";
import { readTransactionPage } from "../../../src/app/transactions/transaction-list-data";
import { cursorOf, TRANSACTION_BATCH } from "../../../src/app/transactions/transaction-list-view";
import { createAccount } from "../../../src/ledger/accounts";
import { createTransaction } from "../../../src/ledger/transactions";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";

const session = vi.hoisted(() => ({ require: vi.fn(async () => undefined) }));
vi.mock("next/cache", () => ({ cacheTag: () => undefined, cacheLife: () => undefined }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: session.require }));

const COUNT = 2 * TRANSACTION_BATCH + 3;

describe("loadTransactionsAction", () => {
  let dataDir: string;

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    const accountId = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    }).id;
    for (let index = 1; index <= COUNT; index++) {
      createTransaction(db, {
        accountId,
        date: "2026-02-01",
        label: `Entry ${index}`,
        kind: "expense",
        amount: -index,
      });
    }
    db.$client.close();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("continues the first page batch by batch, down to the last transaction", async () => {
    const first = await readTransactionPage(null, TRANSACTION_BATCH);
    const second = await loadTransactionsAction(cursorOf(first.rows)!);
    const third = await loadTransactionsAction(cursorOf(second.rows)!);

    expect([first, second, third].map(({ rows, hasMore }) => [rows.length, hasMore])).toEqual([
      [TRANSACTION_BATCH, true],
      [TRANSACTION_BATCH, true],
      [3, false],
    ]);
    const amounts = [first, second, third].flatMap(({ rows }) => rows.map(({ amount }) => -amount));
    expect(amounts).toEqual(Array.from({ length: COUNT }, (_, index) => COUNT - index));
  });

  it("refuses a malformed cursor and a visitor without a session", async () => {
    await expect(loadTransactionsAction({ date: "2026-02-31", id: 1 })).rejects.toThrow();
    await expect(loadTransactionsAction({ date: "2026-02-01", id: 0 })).rejects.toThrow();

    session.require.mockRejectedValueOnce(new Error("signed out"));
    await expect(loadTransactionsAction({ date: "2026-02-01", id: 1 })).rejects.toThrow(
      "signed out",
    );
  });
});
