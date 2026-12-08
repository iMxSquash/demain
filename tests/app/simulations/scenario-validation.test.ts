import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import type { ModificationProblemReason } from "../../../src/domain/modification";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { loadScenarioPage } from "../../../src/app/simulations/data";
import { validateScenarioAction } from "../../../src/app/simulations/actions";
import {
  changeRows,
  noteTexts,
  refusalRows,
  validatedSummary,
  type ValidationTranslate,
} from "../../../src/app/simulations/[id]/validate/validation-view";
import type { EditorTranslate } from "../../../src/app/simulations/[id]/scenario-view";
import { createAccount } from "../../../src/ledger/accounts";
import { createCategory } from "../../../src/ledger/categories";
import {
  createPlannedItem,
  listPlannedItems,
  saveOccurrenceOverride,
} from "../../../src/ledger/planned-items";
import {
  addModification,
  createScenario,
  getScenario,
  type ModificationInput,
} from "../../../src/ledger/scenarios";
import { previewScenarioValidation } from "../../../src/ledger/scenario-validation";
import { getSimulationSettings } from "../../../src/ledger/simulation-settings";
import { createTransaction } from "../../../src/ledger/transactions";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";

const holder = vi.hoisted(() => ({
  db: null as unknown,
  jar: new Map<string, string>(),
  refreshData: vi.fn(),
  requireSession: vi.fn(async () => undefined),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => holder.jar.set(name, value),
    get: (name: string) => {
      const value = holder.jar.get(name);
      return value === undefined ? undefined : { value };
    },
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (location: string) => {
    throw new Error(`redirect:${location}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTimeZone: async () => "UTC",
  getTranslations: async (namespace: string) => {
    const t = createTranslator({
      locale: "en",
      messages: en,
      namespace: namespace as "simulations",
    });
    return (key: string, values?: Record<string, string>) => t(key as "copyName", values);
  },
}));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: holder.refreshData }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

const TODAY = "2026-12-10";

function translatorOf(messages: typeof en, locale: string, namespace: string) {
  const t = createTranslator({ locale, messages, namespace: namespace as "simulations" });
  return (key: string, values?: Record<string, string | number>) => t(key as "copyName", values);
}

const validateT: ValidationTranslate = translatorOf(en, "en", "simulations.validate");
const editorT: EditorTranslate = translatorOf(en, "en", "simulations.editor");
const plannedT = translatorOf(en, "en", "planned");

describe("validating a scenario from the app", () => {
  let dataDir: string;
  let db: AppDatabase;
  let checkingId: number;
  let savingsId: number;
  let subscriptionsId: number;
  let groceriesId: number;

  const flashed = () => decodeFlash(holder.jar.get(FLASH_COOKIE));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    holder.jar.clear();
    holder.refreshData.mockClear();
    holder.requireSession.mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    const details = { currency: "EUR", openingDate: "2026-01-01" } as const;
    checkingId = createAccount(db, {
      ...details,
      name: "Checking",
      kind: "checking",
      openingBalance: 300_000,
    }).id;
    savingsId = createAccount(db, {
      ...details,
      name: "Savings",
      kind: "savings",
      openingBalance: 50_000,
    }).id;
    subscriptionsId = createCategory(db, { name: "Subscriptions" }).id;
    groceriesId = createCategory(db, { name: "Groceries" }).id;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function monthlyStreaming() {
    return createPlannedItem(db, {
      name: "Streaming",
      kind: "expense",
      accountId: checkingId,
      categoryId: subscriptionsId,
      startDate: "2026-01-05",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -1_299,
    }).id;
  }

  function yearly(plannedItemId: number): ModificationInput {
    return {
      type: "subscription_change",
      label: "Streaming yearly",
      parameters: {
        target: { kind: "existing", plannedItemId },
        mode: "yearly",
        amount: 12_990,
        startDate: "2027-01-05",
      },
    };
  }

  function scenarioWith(...inputs: ModificationInput[]) {
    const { id } = createScenario(db, "Music yearly", TODAY);
    const ids = inputs.map((input) => addModification(db, id, input).id);
    return { scenarioId: id, modificationIds: ids };
  }

  function view(scenarioId: number) {
    const page = loadScenarioPage(db, scenarioId)!;
    const { plan } = previewScenarioValidation(db, scenarioId, TODAY);
    return { page, plan };
  }

  it("the confirmation lists the end of the monthly item and the new yearly one", () => {
    const { scenarioId } = scenarioWith(yearly(monthlyStreaming()));
    const { page, plan } = view(scenarioId);

    expect(changeRows(plan, page, validateT, plannedT, "en")).toEqual([
      {
        title: "End Streaming on Jan 4, 2027",
        detail:
          "Its occurrences from Jan 5, 2027 are no longer planned. From Streaming yearly, a subscription change.",
      },
      {
        title: "New planned item Streaming yearly",
        detail:
          "-€129.90 yearly on Jan 5, from Jan 5, 2027, Checking, Subscriptions. From Streaming yearly, a subscription change.",
      },
    ]);
    expect(noteTexts(plan, page, validateT, "en")).toEqual([]);
  });

  it("words a raise as a version with its schedule, and a loan with its last payment", () => {
    const salaryId = createPlannedItem(db, {
      name: "Salary",
      kind: "income",
      accountId: checkingId,
      startDate: "2026-01-28",
      repetition: { kind: "monthly_on_day", day: 28 },
      amount: 245_000,
    }).id;
    const { scenarioId } = scenarioWith(
      {
        type: "income_change",
        label: "Raise",
        parameters: {
          target: { kind: "existing", plannedItemId: salaryId },
          change: { kind: "amount", amount: 260_000 },
          effectiveDate: "2027-02-01",
        },
      },
      {
        type: "loan",
        label: "Car loan",
        parameters: {
          principal: 1_000_000,
          months: 3,
          annualRateBp: 0,
          receivedOn: "2027-01-15",
          paymentAccountId: checkingId,
          principalAccountId: null,
          categoryId: null,
        },
      },
    );
    const { page, plan } = view(scenarioId);

    expect(changeRows(plan, page, validateT, plannedT, "en")).toEqual([
      {
        title: "Salary becomes +€2,600.00 from Feb 1, 2027",
        detail: "Monthly on day 28, as now. From Raise, an income change.",
      },
      {
        title: "New planned item Car loan",
        detail:
          "-€3,333.33 monthly on day 15, from Feb 15, 2027, Checking, then -€3,333.34 on Apr 15, 2027. From Car loan, a loan.",
      },
    ]);
  });

  it("lists interest as not converted and the override of a category", () => {
    for (const month of ["2026-09", "2026-10", "2026-11"])
      createTransaction(db, {
        accountId: checkingId,
        date: `${month}-12`,
        amount: -30_000,
        kind: "expense",
        label: "SHOP",
        categoryId: groceriesId,
      });
    const { scenarioId } = scenarioWith(
      {
        type: "interest_projection",
        label: "Savings interest",
        parameters: {
          accountId: savingsId,
          annualRateBp: 300,
          frequency: "monthly",
          startDate: "2027-01-01",
        },
      },
      {
        type: "category_budget_change",
        label: "Less groceries",
        parameters: {
          accountId: checkingId,
          categoryId: groceriesId,
          startMonth: "2027-01",
          change: { kind: "percent", basisPoints: -2_000 },
        },
      },
    );
    const { page, plan } = view(scenarioId);

    expect(changeRows(plan, page, validateT, plannedT, "en")).toEqual([]);
    expect(noteTexts(plan, page, validateT, "en")).toEqual([
      "Savings interest is not converted: it stays an estimate in simulations.",
      "Estimation settings: the estimate of Groceries, Checking becomes €240.00 a month, for every simulation, from today. The modification said from January 2027; the setting has no date.",
    ]);
  });

  it("a refused validation lists every reason and writes nothing", async () => {
    const { scenarioId, modificationIds } = scenarioWith(
      {
        type: "one_off_purchase",
        label: "Car mats",
        parameters: { accountId: 999, date: "2027-02-01", amount: 5_000, categoryId: null },
      },
      {
        type: "subscription_change",
        label: "Gone",
        parameters: {
          target: { kind: "existing", plannedItemId: 999 },
          mode: "none",
          startDate: "2027-01-05",
        },
      },
    );
    const { page, plan } = view(scenarioId);

    expect(refusalRows(plan, page, editorT, "en")).toEqual([
      {
        id: modificationIds[0],
        label: "Car mats",
        typeText: "One-off purchase",
        problems: ["the account of this modification no longer exists."],
        editHref: `/simulations/${scenarioId}/modifications/${modificationIds[0]}/edit`,
      },
      {
        id: modificationIds[1],
        label: "Gone",
        typeText: "Subscription change",
        problems: ["the planned item of this modification no longer exists."],
        editHref: `/simulations/${scenarioId}/modifications/${modificationIds[1]}/edit`,
      },
    ]);

    await expect(validateScenarioAction(scenarioId)).rejects.toThrow(
      new RegExp(`^redirect:/simulations/${scenarioId}/validate\\?refused=1$`),
    );
    expect(getScenario(db, scenarioId).status).toBe("draft");
    expect(listPlannedItems(db, { includeCancelled: true })).toEqual([]);
    expect(flashed()).toBeNull();
  });

  it("every problem reason has a message in English and in French (ADR-014)", () => {
    // `satisfies` fails to compile when a reason is added without being listed here.
    const reasons = Object.keys({
      accountMissing: true,
      accountArchived: true,
      categoryMissing: true,
      plannedItemMissing: true,
      plannedItemKind: true,
      accountKind: true,
      dateNotAfterToday: true,
      parametersInvalid: true,
      goalUnreachable: true,
      plannedItemEnded: true,
      plannedItemChangedOccurrence: true,
      categoryArchived: true,
      transferCrossCurrency: true,
      dateBeforeItemStart: true,
      plannedItemOneOff: true,
    } satisfies Record<ModificationProblemReason, true>);

    for (const messages of [en, fr])
      expect(Object.keys(messages.simulations.editor.problems)).toEqual(
        expect.arrayContaining(reasons),
      );
  });

  it("a change the planned item write would refuse is listed with the first date allowed (#275)", async () => {
    const monthly = monthlyStreaming();
    // A skipped occurrence after the end the scenario plans: ending the item is refused.
    saveOccurrenceOverride(db, monthly, {
      nominalDate: "2027-02-05",
      status: "cancelled",
      overrideDate: null,
      overrideAmount: null,
    });
    const { scenarioId } = scenarioWith(yearly(monthly));
    const { page, plan } = view(scenarioId);

    expect(refusalRows(plan, page, editorT, "en").map(({ problems }) => problems)).toEqual([
      [
        "an occurrence of the planned item on or after this date is already paid or changed. Choose Feb 6, 2027 or later.",
      ],
    ]);
    await expect(validateScenarioAction(scenarioId)).rejects.toThrow(
      new RegExp(`^redirect:/simulations/${scenarioId}/validate\\?refused=1$`),
    );
    expect(getScenario(db, scenarioId).status).toBe("draft");
    expect(getSimulationSettings(db).overrides).toEqual([]);
  });

  it("after validation the scenario is read-only and links its planned items", async () => {
    const monthly = monthlyStreaming();
    const { scenarioId } = scenarioWith(yearly(monthly));

    await expect(validateScenarioAction(scenarioId)).rejects.toThrow(
      new RegExp(`^redirect:/simulations/${scenarioId}$`),
    );

    expect(holder.requireSession).toHaveBeenCalled();
    expect(holder.refreshData).toHaveBeenCalledOnce();
    const page = loadScenarioPage(db, scenarioId)!;
    expect(page.scenario).toMatchObject({ status: "validated", validatedAt: TODAY });
    expect(page.plannedItems.map(({ name }) => name)).toEqual(["Streaming yearly"]);
    expect(flashed()).toMatchObject({
      kind: "success",
      ref: {
        key: "scenarioValidatedWithChanges",
        values: { name: "Music yearly", changes: "1 planned item ended, 1 created" },
      },
    });
  });

  it("a validated scenario is not validated again: the action goes back to it", async () => {
    const { scenarioId } = scenarioWith(yearly(monthlyStreaming()));
    await expect(validateScenarioAction(scenarioId)).rejects.toThrow(/^redirect:/);
    holder.refreshData.mockClear();

    await expect(validateScenarioAction(scenarioId)).rejects.toThrow(
      new RegExp(`^redirect:/simulations/${scenarioId}$`),
    );
    expect(holder.refreshData).not.toHaveBeenCalled();
    expect(listPlannedItems(db, { includeCancelled: true })).toHaveLength(2);
  });
});

describe("the toast of a validation", () => {
  const enT = translatorOf(en, "en", "simulations.validate");
  const frT = translatorOf(fr as typeof en, "fr", "simulations.validate");

  it("names only the counts that are not zero, the planned items on the first", () => {
    expect(validatedSummary({ ended: 1, changed: 0, created: 1 }, enT)).toBe(
      "1 planned item ended, 1 created",
    );
    expect(validatedSummary({ ended: 0, changed: 2, created: 3 }, enT)).toBe(
      "2 planned items changed, 3 created",
    );
    expect(validatedSummary({ ended: 0, changed: 0, created: 1 }, enT)).toBe(
      "1 planned item created",
    );
    expect(validatedSummary({ ended: 1, changed: 0, created: 2 }, frT)).toBe(
      "1 élément planifié terminé, 2 créés",
    );
    expect(validatedSummary({ ended: 2, changed: 1, created: 0 }, frT)).toBe(
      "2 éléments planifiés terminés, 1 modifié",
    );
  });

  it("says nothing more when nothing changed", () => {
    expect(validatedSummary({ ended: 0, changed: 0, created: 0 }, enT)).toBeNull();
  });
});
