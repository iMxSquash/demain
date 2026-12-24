// Fills an empty data directory with synthetic data: `npm run demo:seed`. It runs through
// Vitest because the ledger modules import each other without an extension, which plain Node
// cannot resolve. It is not part of `npm test`.
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test } from "vitest";

import { checkPassword, MIN_PASSWORD_LENGTH, setupOwner } from "../../src/auth/owner";
import { listAccounts } from "../../src/ledger/accounts";
import { listBalanceAssertions } from "../../src/ledger/balance-assertions";
import { listDueOccurrences } from "../../src/ledger/planned-matching";
import { listPlannedItems } from "../../src/ledger/planned-items";
import { countUncategorizedTransactions } from "../../src/ledger/transactions";
import { todayIn } from "../../src/i18n/dates";
import { migrateDatabase, openDatabase, type AppDatabase } from "../../src/storage/database";
import { parseEnv } from "../../src/storage/env";
import { seedDemo } from "./seed-data";

function expectDemoCounts(db: AppDatabase, today: string): void {
  expect(countUncategorizedTransactions(db)).toBe(7);
  expect(listDueOccurrences(db, today).due).toHaveLength(2);
  const accounts = listAccounts(db);
  expect(accounts).toHaveLength(4);
  // The assertion on Compte courant (created first) matches the ledger.
  expect(listBalanceAssertions(db, accounts[0]?.id ?? 0).map(({ gap }) => gap)).toEqual([0]);
  expect(listPlannedItems(db, { includeCancelled: true }).length).toBeGreaterThanOrEqual(6);
}

test("seeds the demo data dir", async () => {
  // Every check runs before anything is written: a directory in use is never touched.
  const dataDir = parseEnv(process.env).DEMAIN_DATA_DIR;
  const password = process.env.DEMAIN_DEMO_PASSWORD;
  if (!password) {
    throw new Error("Set DEMAIN_DEMO_PASSWORD to the password the demo account will use.");
  }
  const issue = checkPassword(password);
  if (issue) {
    throw new Error(
      issue === "tooShort"
        ? `DEMAIN_DEMO_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`
        : "DEMAIN_DEMO_PASSWORD is too long.",
    );
  }
  // Stronger than `hasOwner`: even opening an existing database writes its WAL files.
  if (existsSync(dataDir) && readdirSync(dataDir).length > 0) {
    throw new Error(
      `${dataDir} is not empty and may already hold an account. Point DEMAIN_DATA_DIR at an empty or new directory.`,
    );
  }

  const db = openDatabase(dataDir);
  try {
    migrateDatabase(db);
    const token = randomBytes(32).toString("hex");
    const setup = await setupOwner(db, {
      providedToken: token,
      expectedToken: token,
      password,
      now: new Date(),
    });
    expect(setup).toEqual({ ok: true });

    const today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date());
    const { upcomingNextMonth } = seedDemo(db, today);
    expectDemoCounts(db, today);

    console.log(
      [
        `Demo data written to ${dataDir}, dated from ${today}:`,
        "- 4 open accounts (EUR checking, two savings books, USD checking) and 1 archived;",
        "- 7 categories and 1 archived, 2 categorization rules, 1 USD to EUR rate;",
        "- 6 months of history plus this month, with 7 transactions to categorize;",
        "- 9 planned items (1 cancelled), 2 of them due;",
        "- 1 balance assertion and 1 draft scenario with 2 modifications.",
        upcomingNextMonth
          ? "Today is the last day of the month: the coming occurrences fall next month."
          : "The coming occurrences fall between tomorrow and the end of the month.",
        "Run `npm run build` once, then start the server:",
        `DEMAIN_DATA_DIR=${dataDir} npm run start -- --port 3100`,
        "Open http://localhost:3100/login and sign in with DEMAIN_DEMO_PASSWORD.",
      ].join("\n"),
    );
  } finally {
    db.$client.close();
  }
});

// Keeps the counts true whatever the day: start of month, the day the queue switches month,
// short months and the last day of a month or a year.
test.each([
  "2027-01-03",
  "2027-01-07",
  "2027-01-08",
  "2027-02-28",
  "2028-02-29",
  "2027-03-30",
  "2027-03-31",
  "2027-12-31",
])("keeps the demo counts on %s", (today) => {
  const dir = mkdtempSync(path.join(tmpdir(), "demain-demo-"));
  const db = openDatabase(dir);
  try {
    migrateDatabase(db);
    seedDemo(db, today);
    expectDemoCounts(db, today);
  } finally {
    db.$client.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
