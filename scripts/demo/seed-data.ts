// Synthetic demo data for visual checks. Writes only through the ledger, so every domain rule
// holds. Everything is dated from `today`, so the screens look current on any day.
import { addDays, addMonths, daysInMonth, parseDate } from "../../src/domain/calendar-date";
import type { Repetition } from "../../src/domain/recurrence";
import { archiveAccount, createAccount } from "../../src/ledger/accounts";
import { saveBalanceAssertion } from "../../src/ledger/balance-assertions";
import { archiveCategory, createCategory } from "../../src/ledger/categories";
import { createRule } from "../../src/ledger/categorization-rules";
import { saveExchangeRate, setReferenceCurrency } from "../../src/ledger/exchange-rates";
import { cancelPlannedItem, createPlannedItem } from "../../src/ledger/planned-items";
import { addModification, createScenario } from "../../src/ledger/scenarios";
import { createTransaction, createTransfer } from "../../src/ledger/transactions";
import type { AppDatabase } from "../../src/storage/database";

const HISTORY_MONTHS = 6;
const UNCATEGORIZED_DAYS = 7;
const GROCERY_AMOUNTS = [4280, 1890, 6735, 2450, 9310, 1275, 5560, 3820, 7140, 2995];
const UNCATEGORIZED = [
  { label: "Boulangerie", amount: -680 },
  { label: "Marché", amount: -2340 },
  { label: "Librairie", amount: -1850 },
  { label: "Fleuriste", amount: -2500 },
  { label: "Pressing", amount: -1420 },
  { label: "Quincaillerie", amount: -3175 },
  { label: "Café", amount: -460 },
];

export interface DemoSummary {
  /** True when the coming planned occurrences fall next month, today being its last day. */
  upcomingNextMonth: boolean;
}

function firstOfMonth(date: string): string {
  return `${date.slice(0, 8)}01`;
}

/** The day of the month, clamped to that month's length; null when it is after today. */
function dayOf(monthStart: string, day: number, today: string): string | null {
  const { year, month } = parseDate(monthStart);
  const date = `${monthStart.slice(0, 8)}${String(Math.min(day, daysInMonth(year, month))).padStart(2, "0")}`;
  return date <= today ? date : null;
}

export function seedDemo(db: AppDatabase, today: string): DemoSummary {
  const thisMonth = firstOfMonth(today);
  const historyStart = addMonths(thisMonth, -HISTORY_MONTHS);
  const lastDayOfPreviousMonth = addDays(thisMonth, -1);

  setReferenceCurrency(db, "EUR");
  saveExchangeRate(db, { date: addMonths(today, -1), base: "USD", quote: "EUR", rate: "0,9240" });

  const opening = { openingDate: historyStart };
  const courant = createAccount(db, {
    ...opening,
    name: "Compte courant",
    kind: "checking",
    currency: "EUR",
    openingBalance: 185_000,
  });
  const livretA = createAccount(db, {
    ...opening,
    name: "Livret A",
    kind: "savings",
    currency: "EUR",
    openingBalance: 820_000,
    depositCeiling: 2_295_000,
  });
  createAccount(db, {
    ...opening,
    name: "Livret Jeune",
    kind: "savings",
    currency: "EUR",
    openingBalance: 160_000,
    depositCeiling: 160_000,
    overflowAccountId: livretA.id,
  });
  createAccount(db, {
    ...opening,
    name: "Compte USD",
    kind: "checking",
    currency: "USD",
    openingBalance: 45_000,
  });
  const ancien = createAccount(db, {
    ...opening,
    name: "Ancien compte",
    kind: "checking",
    currency: "EUR",
    openingBalance: 0,
  });
  archiveAccount(db, ancien.id, today);

  const category = (name: string, icon: string) => createCategory(db, { name, icon }).id;
  const logement = category("Logement", "house");
  const courses = category("Courses", "basket");
  const transport = category("Transport", "bus");
  const abonnements = category("Abonnements", "phone");
  const loisirs = category("Loisirs", "ticket");
  const revenus = category("Revenus", "briefcase");
  const sante = category("Santé", "first-aid");
  archiveCategory(db, category("Ancienne catégorie", "tag"));

  // Rules only apply to imports, so they never touch the rows entered below.
  createRule(db, { operator: "contains", value: "LOYER", categoryId: logement });
  createRule(db, { operator: "starts_with", value: "CARTE MARCHE", categoryId: courses });

  // The balance of Compte courant at the end of last month, for a gapless assertion.
  let courantAtMonthEnd = courant.openingBalance;
  const spend = (
    date: string | null,
    amount: number,
    label: string,
    categoryId: number | null,
  ): void => {
    if (date === null) return;
    createTransaction(db, {
      accountId: courant.id,
      date,
      amount,
      kind: amount < 0 ? "expense" : "income",
      label,
      paymentMode: amount < 0 ? "card" : "transfer",
      categoryId,
    });
    if (date <= lastDayOfPreviousMonth) courantAtMonthEnd += amount;
  };

  for (let index = 0; index <= HISTORY_MONTHS; index += 1) {
    const month = addMonths(historyStart, index);
    const at = (day: number) => dayOf(month, day, today);
    spend(at(1), 214_000, "Salaire", revenus);
    const savingsDate = at(2);
    if (savingsDate !== null) {
      createTransfer(db, {
        sourceId: courant.id,
        destinationId: livretA.id,
        amount: 20_000,
        date: savingsDate,
        label: "Épargne mensuelle",
      });
      if (savingsDate <= lastDayOfPreviousMonth) courantAtMonthEnd -= 20_000;
    }
    spend(at(12), -72_000, "Loyer", logement);
    const groceries = 8 + (index % 3);
    for (let row = 0; row < groceries; row += 1) {
      const amount = GROCERY_AMOUNTS[(row + index) % GROCERY_AMOUNTS.length] ?? 2000;
      spend(at(3 + row * 3), -amount, "Supermarché", courses);
    }
    spend(at(6), -(2_400 + index * 150), "Titre de transport", transport);
    spend(at(19), -(5_200 + (index % 2) * 900), "Carburant", transport);
    spend(at(15), -1_099, "Streaming musical", abonnements);
    spend(at(20), -4_820, "Box internet", abonnements);
    spend(at(9), -(1_800 + index * 240), "Cinéma", loisirs);
    spend(at(23), -(3_500 + (index % 3) * 1_100), "Concert", loisirs);
    if (index % 2 === 1) spend(at(17), -2_350, "Pharmacie", sante);
  }

  // Seven rows to categorize, all in one month that is fully past on these days.
  const queueMonth =
    parseDate(today).day > UNCATEGORIZED_DAYS ? thisMonth : addMonths(thisMonth, -1);
  UNCATEGORIZED.forEach(({ label, amount }, index) => {
    spend(dayOf(queueMonth, index + 1, today), amount, label, null);
  });

  saveBalanceAssertion(db, {
    accountId: courant.id,
    date: lastDayOfPreviousMonth,
    amount: courantAtMonthEnd,
  });

  // Recurring items start tomorrow, so none is due: their first occurrences fall between
  // tomorrow and the end of the month, or early next month when today is its last day.
  const tomorrow = addDays(today, 1);
  const upcomingNextMonth = firstOfMonth(tomorrow) !== thisMonth;
  const { year, month } = parseDate(today);
  const monthLength = daysInMonth(year, month);
  const upcomingDay = (offset: number): number =>
    upcomingNextMonth ? offset + 1 : Math.min(parseDate(tomorrow).day + offset, monthLength);
  const plan = (
    name: string,
    kind: "expense" | "income" | "transfer",
    amount: number,
    repetition: Repetition | null,
    startDate: string,
    more: {
      categoryId?: number;
      destinationAccountId?: number;
      acceptsMultipleTransactions?: boolean;
    } = {},
  ) =>
    createPlannedItem(db, {
      name,
      kind,
      amount,
      accountId: courant.id,
      repetition,
      startDate,
      businessDayRule: "none",
      ...more,
    });
  const monthlyOn = (day: number): Repetition => ({ kind: "monthly_on_day", day });

  plan("Loyer", "expense", -72_000, monthlyOn(upcomingDay(0)), tomorrow, { categoryId: logement });
  plan("Streaming musical", "expense", -1_099, monthlyOn(upcomingDay(1)), tomorrow, {
    categoryId: abonnements,
  });
  plan("Assurance auto", "expense", -4_820, monthlyOn(upcomingDay(2)), tomorrow, {
    categoryId: transport,
  });
  plan("Courses", "expense", -9_000, monthlyOn(upcomingDay(3)), tomorrow, {
    categoryId: courses,
    acceptsMultipleTransactions: true,
  });
  plan("Salaire", "income", 214_000, monthlyOn(1), tomorrow, { categoryId: revenus });
  plan("Épargne", "transfer", -20_000, monthlyOn(2), tomorrow, {
    destinationAccountId: livretA.id,
  });
  // The only two due payments: one past occurrence each, still unpaid.
  plan("Assurance habitation", "expense", -18_600, { kind: "yearly" }, addDays(today, -10), {
    categoryId: logement,
  });
  plan("Révision chaudière", "expense", -9_500, null, addDays(today, -3), { categoryId: logement });
  const cancelled = plan("Salle de sport", "expense", -2_990, monthlyOn(5), historyStart, {
    categoryId: loisirs,
  });
  cancelPlannedItem(db, cancelled.id);

  const scenario = createScenario(db, "Changer de voiture", today);
  addModification(db, scenario.id, {
    type: "one_off_purchase",
    label: "Voiture d'occasion",
    parameters: {
      accountId: courant.id,
      date: addMonths(today, 2),
      amount: 850_000,
      categoryId: transport,
    },
  });
  addModification(db, scenario.id, {
    type: "savings_goal",
    label: "Mettre de côté chaque mois",
    parameters: {
      sourceAccountId: courant.id,
      savingsAccountId: livretA.id,
      firstTransferDate: addMonths(thisMonth, 1),
      mode: { kind: "monthly", amount: 15_000, endDate: null },
    },
  });

  return { upcomingNextMonth };
}
