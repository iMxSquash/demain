import type { PlannedItemInput } from "../../../src/domain/planned-item";
import { archiveAccount, createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { createTransaction } from "../../../src/ledger/transactions";
import type { AppDatabase } from "../../../src/storage/database";

// Synthetic data of the Home and Overview tests.
export const TODAY = "2026-12-10";

export function seedAccounts(db: AppDatabase, openingDate = "2026-09-01") {
  const open = { currency: "EUR", openingDate };
  const checking = createAccount(db, {
    ...open,
    name: "Current account",
    kind: "checking",
    openingBalance: 300_000,
  });
  const savings = createAccount(db, {
    ...open,
    name: "Savings A",
    kind: "savings",
    openingBalance: 856_394,
    depositCeiling: 2_295_000,
  });
  createAccount(db, {
    ...open,
    name: "Savings Full",
    kind: "savings",
    openingBalance: 160_000,
    depositCeiling: 160_000,
    overflowAccountId: savings.id,
  });
  createAccount(db, { ...open, name: "Savings Open", kind: "savings", openingBalance: 5_000 });
  const old = createAccount(db, { ...open, name: "Old", kind: "savings", openingBalance: 0 });
  archiveAccount(db, old.id, TODAY);
  return { checking: checking.id, savings: savings.id };
}

export function seedMonth(db: AppDatabase) {
  const { checking, savings } = seedAccounts(db);
  const housing = createCategory(db, { name: "Housing", color: "peach" }).id;
  const car = createCategory(db, { name: "Car" }).id;
  const move = (date: string, amount: number, label: string, categoryId?: number) =>
    createTransaction(db, {
      accountId: checking,
      date,
      amount,
      kind: amount > 0 ? "income" : "expense",
      label,
      ...(categoryId === undefined ? {} : { categoryId }),
    });
  move("2026-12-02", 214_000, "SALARY", car);
  move("2026-12-03", -60_000, "PLUMBER", housing);
  move("2026-12-04", -20_000, "SHOP");
  move("2026-12-05", -20_000, "BAKERY");

  const plan = (name: string, date: string, amount: number, over: Partial<PlannedItemInput> = {}) =>
    createPlannedItem(db, {
      name,
      kind: "expense",
      accountId: checking,
      startDate: date,
      repetition: null,
      amount,
      ...over,
    });
  plan("Phone", "2026-12-06", -2_000);
  plan("Rent", "2026-12-12", -72_000, { categoryId: housing });
  plan("Fuel", "2026-12-15", -9_000, {
    categoryId: car,
    acceptsMultipleTransactions: true,
    repetition: { kind: "monthly_on_day", day: 15 },
  });
  plan("To savings", "2026-12-28", -20_000, { kind: "transfer", destinationAccountId: savings });
  return { checking, savings };
}
