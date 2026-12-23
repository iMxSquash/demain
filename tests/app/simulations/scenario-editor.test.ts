import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import {
  addModificationAction,
  addToLifeEventAction,
  deleteModificationAction,
  moveModificationAction,
  previewSavingsGoalAction,
  updateModificationAction,
} from "../../../src/app/simulations/[id]/modification-actions";
import type { ModificationType } from "../../../src/domain/modification";
import {
  AddModificationMenu,
  ModificationList,
} from "../../../src/app/simulations/[id]/modification-list";
import {
  addMenuItems,
  alsoChangedTexts,
  modificationRows,
  PlannedItemsCreated,
  type EditorTranslate,
} from "../../../src/app/simulations/[id]/scenario-view";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { loadFormLookups, loadLineEstimates } from "../../../src/app/simulations/data";
import { createCategory } from "../../../src/ledger/categories";
import { createTransaction } from "../../../src/ledger/transactions";
import { setEstimateOverride } from "../../../src/ledger/simulation-settings";
import { formOf, type FieldsProps } from "../../../src/app/simulations/[id]/modification-registry";
import {
  CategoryBudgetChangeFields,
  IncomeChangeFields,
  InterestProjectionFields,
  LifeEventFields,
  LoanFields,
  ModificationForm,
  SavingsGoalFields,
} from "../../../src/app/simulations/[id]/modification-form";
import { createAccount } from "../../../src/ledger/accounts";
import type { PlannedItemInput } from "../../../src/domain/planned-item";
import type { ValidationRecord } from "../../../src/domain/scenario-validation";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { addModification, createScenario, getScenario } from "../../../src/ledger/scenarios";
import { getComparison } from "../../../src/ledger/simulation";
import { accounts, modifications, scenarios } from "../../../src/storage/schema";
import { eq } from "drizzle-orm";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { flat } from "../page-text";
import { translateKey } from "../translate-key";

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
vi.mock("next-intl/server", () => ({ getTimeZone: async () => "UTC" }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: holder.refreshData }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

const TODAY = "2026-11-29";

const editorT = createTranslator({ locale: "en", messages: en, namespace: "simulations.editor" });
const t: EditorTranslate = (key, values) => editorT(key as "metaTitle", values);

function render(node: ReactNode): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages: en } as ComponentProps<typeof NextIntlClientProvider>,
      node,
    ),
  );
}

/** A form of the editor with the given fields, as the page renders it before it is interactive. */
function renderForm(
  Fields: (props: FieldsProps) => ReactNode,
  initialValues: Record<string, string>,
  props: FieldsProps,
): string {
  type FormProps = ComponentProps<typeof ModificationForm>;
  const frame: Omit<FormProps, "children"> = {
    action: async () => null,
    initialValues,
    submitLabel: "Add",
    pendingLabel: "Adding…",
    cancelHref: "/",
  };
  return render(createElement(ModificationForm, frame as FormProps, createElement(Fields, props)));
}

function purchaseForm(values: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}

describe("the scenario editor", () => {
  let dataDir: string;
  let db: AppDatabase;
  let accountId: number;
  let scenarioId: number;

  const flashed = () => decodeFlash(holder.jar.get(FLASH_COOKIE));
  const labels = () => getScenario(db, scenarioId).modifications.map(({ label }) => label);
  const purchase = (label: string, overrides: Record<string, unknown> = {}) =>
    addModification(db, scenarioId, {
      type: "one_off_purchase",
      label,
      parameters: {
        accountId,
        date: "2027-01-15",
        amount: 120_000,
        categoryId: null,
        ...overrides,
      },
    });
  const rowsOf = (problems = getComparison(db, comparisonOptions()).simulations[1]!.problems) =>
    modificationRows({
      scenario: getScenario(db, scenarioId),
      problems,
      ...loadFormLookups(db),
      t,
      locale: "en",
    });
  const plannedItem = (overrides: Partial<PlannedItemInput> = {}) =>
    createPlannedItem(db, {
      name: "Phone plan",
      kind: "expense",
      accountId,
      startDate: "2026-06-05",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -1_999,
      ...overrides,
    }).id;
  const salary = () =>
    plannedItem({ name: "Salary", kind: "income", amount: 245_000, startDate: "2026-06-01" });
  const comparisonOptions = () => ({
    scenarioIds: [scenarioId],
    choice: { kind: "months", months: 12 } as const,
    today: TODAY,
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    holder.jar.clear();
    holder.refreshData.mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    accountId = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 100_000,
    }).id;
    scenarioId = createScenario(db, "Buy a car", "2026-11-01").id;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("adds a one-off purchase and lists it with its summary", async () => {
    const form = purchaseForm({
      label: " Sofa ",
      accountId: String(accountId),
      date: "2027-01-15",
      amount: "1200,50",
      categoryId: "",
    });

    await expect(addModificationAction(scenarioId, "one_off_purchase", null, form)).rejects.toThrow(
      `redirect:/simulations/${scenarioId}`,
    );

    const [stored] = getScenario(db, scenarioId).modifications;
    expect(stored).toMatchObject({
      label: "Sofa",
      type: "one_off_purchase",
      parameters: { accountId, date: "2027-01-15", amount: 120_050, categoryId: null },
    });
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "modificationAdded" } });
    expect(holder.refreshData).toHaveBeenCalledOnce();
    expect(rowsOf()).toMatchObject([
      {
        label: "Sofa",
        typeText: "One-off purchase",
        summary: "-€1,200.50 on Jan 15, 2027, Checking",
        problems: [],
      },
    ]);
  });

  it("draws the amount of a summary through Amount, signed and uncoloured (#330)", () => {
    purchase("Sofa");

    const markup = render(createElement(ModificationList, { isDraft: true, rows: rowsOf() }));

    expect(markup).toMatch(/<span data-amount="">\u2212€[\d,.]+<\/span><\/span> on /);
    expect(markup).not.toMatch(/text-(negative|positive)/);
  });

  it("the add menu is a solid floating surface without shadow (#330)", () => {
    const markup = render(
      createElement(AddModificationMenu, { items: addMenuItems(scenarioId, t) }),
    );

    expect(markup).toContain("rounded-control border border-border-glass bg-surface-float");
    expect(markup).not.toContain("shadow-");
  });

  it("refuses a purchase dated today on its field", async () => {
    const typed = {
      label: "Sofa",
      accountId: String(accountId),
      date: TODAY,
      amount: "1200",
      categoryId: "",
    };

    const state = await addModificationAction(
      scenarioId,
      "one_off_purchase",
      null,
      purchaseForm(typed),
    );

    expect(state).toEqual({
      field: "date",
      message: "modificationDateNotAfterToday",
      values: typed,
    });
    expect(labels()).toEqual([]);
    expect(holder.refreshData).not.toHaveBeenCalled();
  });

  it("moves a modification up and down", async () => {
    purchase("Sofa");
    const table = purchase("Table");
    purchase("Lamp");

    await moveModificationAction(table.id, "up");
    expect(labels()).toEqual(["Table", "Sofa", "Lamp"]);

    await moveModificationAction(table.id, "down");
    await moveModificationAction(table.id, "down");
    expect(labels()).toEqual(["Sofa", "Lamp", "Table"]);
    expect(holder.refreshData).toHaveBeenCalledTimes(3);
  });

  it("deletes a modification after confirmation", async () => {
    const sofa = purchase("Sofa");
    purchase("Table");

    // The list only opens a dialog: the delete itself is the form of that dialog.
    const markup = render(createElement(ModificationList, { isDraft: true, rows: rowsOf() }));
    expect(markup).toMatch(/<button type="button" aria-label="Delete Sofa"/);
    expect(labels()).toEqual(["Sofa", "Table"]);

    await deleteModificationAction(sofa.id);

    expect(labels()).toEqual(["Table"]);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "modificationDeleted" } });
    expect(holder.refreshData).toHaveBeenCalledOnce();
  });

  it("edits a purchase and refuses what the form cannot send", async () => {
    const sofa = purchase("Sofa");
    const other = createScenario(db, "Other", "2026-11-01").id;
    const typed = (values: Record<string, string> = {}) =>
      purchaseForm({
        label: "Sofa",
        accountId: String(accountId),
        date: "2027-02-01",
        amount: "75",
        categoryId: "",
        ...values,
      });

    await expect(updateModificationAction(scenarioId, sofa.id, null, typed())).rejects.toThrow(
      `redirect:/simulations/${scenarioId}`,
    );
    expect(getScenario(db, scenarioId).modifications[0]?.parameters).toMatchObject({
      date: "2027-02-01",
      amount: 7_500,
    });
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "modificationSaved" } });

    // The modification belongs to another scenario than the one of the URL.
    await expect(updateModificationAction(other, sofa.id, null, typed())).resolves.toMatchObject({
      message: "modificationMissing",
    });
    // No type at all.
    await expect(
      addModificationAction(scenarioId, "__proto__" as ModificationType, null, typed()),
    ).resolves.toMatchObject({ message: "modificationParametersInvalid" });
    // An archived account is refused on its field.
    db.update(accounts).set({ archived: true }).run();
    await expect(
      addModificationAction(scenarioId, "one_off_purchase", null, typed()),
    ).resolves.toMatchObject({ field: "accountId", message: "modificationAccountRequired" });

    expect(labels()).toEqual(["Sofa"]);
  });

  it("a validated scenario shows no edit control and links its planned items", () => {
    purchase("Sofa");
    db.update(scenarios).set({ status: "validated", validatedAt: "2026-11-20" }).run();

    const markup = render(
      createElement("div", null, [
        createElement(ModificationList, {
          key: "list",
          isDraft: false,
          rows: rowsOf([]),
        }),
        createElement(PlannedItemsCreated, {
          key: "items",
          items: [{ id: 7, name: "Sofa", detail: "Once on 15 Jan 2027, Checking" }],
          alsoChanged: [],
        }),
      ]),
    );

    expect(markup).toContain("Sofa");
    expect(markup).not.toMatch(/aria-label="(Move|Edit|Delete) Sofa/);
    expect(markup).not.toContain("<form");
    expect(markup).toContain('href="/planned/7/edit"');
  });

  describe("Also changed on a validated scenario (#295)", () => {
    const record: ValidationRecord = [
      { kind: "ended", plannedItem: "Streaming", endDate: "2027-01-04" },
      {
        kind: "changed",
        plannedItem: "Salary",
        effectiveFrom: "2027-02-01",
        amount: 260_000,
        currency: "EUR",
      },
      {
        kind: "estimateOverride",
        account: "Checking",
        category: "Food",
        monthlyAmount: 35_000,
        currency: "EUR",
      },
      {
        kind: "estimateOverride",
        account: "Checking",
        category: null,
        monthlyAmount: 0,
        currency: "EUR",
      },
      { kind: "interestNotConverted", account: "Savings A" },
    ];
    const renderCard = (alsoChanged: string[]) =>
      render(createElement(PlannedItemsCreated, { items: [], alsoChanged }));

    it("words each entry of the record in the sentences of section 19", () => {
      const texts = alsoChangedTexts(record, t, "en");

      expect(texts).toEqual([
        "Streaming ends on Jan 4, 2027.",
        "Salary is +€2,600.00 from Feb 1, 2027.",
        "The estimate of Food, Checking is €350.00 a month in the estimation settings.",
        "The estimate of Uncategorized, Checking is €0.00 a month in the estimation settings.",
        "Savings A interest is not converted: it stays an estimate in simulations.",
      ]);
      const markup = renderCard(texts);
      expect(markup).toContain('<h3 class="text-body">Also changed</h3>');
      expect(markup).toContain("Streaming ends on Jan 4, 2027.");
      expect(markup).toContain("No planned item from this scenario is left.");
    });

    it("words the record in French too", () => {
      const frT = createTranslator({ locale: "fr", messages: fr, namespace: "simulations.editor" });
      const texts = alsoChangedTexts(
        record,
        (key, values) => frT(key as "metaTitle", values),
        "fr",
      );

      expect(texts).toHaveLength(5);
      for (const text of texts) expect(text).not.toMatch(/simulations\.editor|\{/);
    });

    it("an empty record and a scenario validated before the record show no Also changed", () => {
      expect(alsoChangedTexts([], t, "en")).toEqual([]);
      expect(alsoChangedTexts(null, t, "en")).toEqual([]);
      expect(renderCard([])).not.toContain("Also changed");
    });
  });

  it("an invalid stored modification shows its problem in text", () => {
    db.insert(modifications)
      .values({
        scenarioId,
        parentId: null,
        position: 0,
        type: "one_off_purchase",
        label: "Broken",
        parameters: "{not json",
      })
      .run();
    purchase("Sofa");
    // Archived directly: the ledger refuses to archive an account that still holds money.
    db.update(accounts).set({ archived: true }).run();

    const rows = rowsOf();
    const markup = render(createElement(ModificationList, { isDraft: true, rows }));

    expect(rows.map(({ problems }) => problems)).toEqual([
      ["this modification cannot be read. Edit it, or delete it."],
      ["an account of this modification is archived."],
    ]);
    expect(markup).toContain("Problem:");
    expect(markup).toContain("This modification applies nothing until it is edited.");
  });

  it("the menu lists every type, the life event last", () => {
    const markup = render(
      createElement(AddModificationMenu, { items: addMenuItems(scenarioId, t) }),
    );

    for (const type of [
      "subscription_change",
      "one_off_purchase",
      "loan",
      "income_change",
      "savings_goal",
      "interest_projection",
      "category_budget_change",
      "life_event",
    ])
      expect(markup).toContain(`href="/simulations/${scenarioId}/modifications/new?type=${type}"`);
    expect(markup).toContain("One-off purchase");
    expect(markup).toContain("<details");
    expect(markup).toContain('id="add-modification"');
  });

  it("adds a yearly change of an existing subscription", async () => {
    const phone = plannedItem();
    const typed = (values: Record<string, string> = {}) =>
      purchaseForm({
        label: "New phone plan",
        target: String(phone),
        accountId: "",
        categoryId: "",
        mode: "yearly",
        amount: "129.90",
        startDate: "2027-01-05",
        ...values,
      });

    // An income is not a subscription, and an unknown id is no target.
    for (const target of [String(salary()), "999", "new-ish"])
      await expect(
        addModificationAction(scenarioId, "subscription_change", null, typed({ target })),
      ).resolves.toMatchObject({ field: "target", message: "modificationSubscriptionRequired" });

    await expect(
      addModificationAction(scenarioId, "subscription_change", null, typed()),
    ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);

    expect(getScenario(db, scenarioId).modifications[0]).toMatchObject({
      label: "New phone plan",
      type: "subscription_change",
      parameters: {
        target: { kind: "existing", plannedItemId: phone },
        mode: "yearly",
        amount: 12_990,
        startDate: "2027-01-05",
      },
    });
    expect(rowsOf()).toMatchObject([
      { summary: "Phone plan, yearly from Jan 5, 2027, -€129.90", problems: [] },
    ]);
  });

  it("None hides and ignores the amount", async () => {
    const phone = plannedItem();

    await expect(
      addModificationAction(
        scenarioId,
        "subscription_change",
        null,
        purchaseForm({
          label: "Stop the phone",
          target: String(phone),
          accountId: "",
          categoryId: "",
          mode: "none",
          amount: "not an amount",
          startDate: "2027-01-05",
        }),
      ),
    ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);

    const [stored] = getScenario(db, scenarioId).modifications;
    expect(stored?.parameters).toEqual({
      target: { kind: "existing", plannedItemId: phone },
      mode: "none",
      startDate: "2027-01-05",
    });
    expect(rowsOf()[0]?.summary).toBe("Phone plan, stops from Jan 5, 2027");
  });

  it("a new subscription needs an account", async () => {
    const typed = {
      label: "Car insurance",
      target: "new",
      accountId: "",
      categoryId: "",
      mode: "monthly",
      amount: "62",
      startDate: "2027-01-15",
    };

    await expect(
      addModificationAction(scenarioId, "subscription_change", null, purchaseForm(typed)),
    ).resolves.toEqual({
      field: "accountId",
      message: "modificationAccountRequired",
      values: typed,
    });

    await expect(
      addModificationAction(
        scenarioId,
        "subscription_change",
        null,
        purchaseForm({ ...typed, accountId: String(accountId) }),
      ),
    ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
    expect(getScenario(db, scenarioId).modifications[0]?.parameters).toEqual({
      target: { kind: "new", accountId, categoryId: null },
      mode: "monthly",
      amount: 6_200,
      startDate: "2027-01-15",
    });
    expect(rowsOf()[0]?.summary).toBe(
      "New subscription, monthly from Jan 15, 2027, -€62.00, Checking",
    );
  });

  it("End is not offered for a new income", async () => {
    const markup = renderForm(
      IncomeChangeFields,
      { label: "", target: "new", change: "amount" },
      { lookups: loadFormLookups(db), today: TODAY },
    );
    expect(markup).toContain('value="amount"');
    expect(markup).not.toContain('value="end"');
    expect(markup).toContain("A new income repeats monthly on the day of the effective date.");

    // A forged request is refused on the field.
    await expect(
      addModificationAction(
        scenarioId,
        "income_change",
        null,
        purchaseForm({
          label: "Side job",
          target: "new",
          accountId: String(accountId),
          categoryId: "",
          change: "end",
          amount: "",
          effectiveDate: "2027-03-01",
        }),
      ),
    ).resolves.toMatchObject({ field: "change", message: "modificationIncomeEndNew" });
    expect(labels()).toEqual([]);
  });

  it("refuses an amount with a third decimal on its field", async () => {
    const pay = salary();
    const typed = (amount: string) =>
      purchaseForm({
        label: "Salary raise",
        target: String(pay),
        accountId: "",
        categoryId: "",
        change: "amount",
        amount,
        effectiveDate: "2027-02-01",
      });

    await expect(
      addModificationAction(scenarioId, "income_change", null, typed("2600.005")),
    ).resolves.toMatchObject({ field: "amount", message: "amountTooManyDecimals" });
    expect(labels()).toEqual([]);

    await expect(
      addModificationAction(scenarioId, "income_change", null, typed("2600")),
    ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
    expect(getScenario(db, scenarioId).modifications[0]?.parameters).toEqual({
      target: { kind: "existing", plannedItemId: pay },
      change: { kind: "amount", amount: 260_000 },
      effectiveDate: "2027-02-01",
    });
    expect(rowsOf()[0]?.summary).toBe("Salary, new amount from Feb 1, 2027, +€2,600.00");
  });

  it("refuses a target whose account is archived", async () => {
    const travel = createAccount(db, {
      name: "Travel card",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 0,
    }).id;
    const card = plannedItem({ name: "Card fee", accountId: travel });
    // Archived directly: the ledger refuses to archive an account with a planned item still running.
    db.update(accounts).set({ archived: true }).run();
    db.update(accounts).set({ archived: false }).where(eq(accounts.id, accountId)).run();

    await expect(
      addModificationAction(
        scenarioId,
        "subscription_change",
        null,
        purchaseForm({
          label: "Card fee",
          target: String(card),
          mode: "none",
          startDate: "2027-01-05",
        }),
      ),
    ).resolves.toMatchObject({ field: "target", message: "modificationSubscriptionRequired" });
    expect(formOf("subscription_change")?.emptyValues(loadFormLookups(db), TODAY).target).toBe(
      "new",
    );
  });

  it("a stored target since deleted is shown as a new one", () => {
    const values = formOf("income_change")?.valuesOf(
      {
        target: { kind: "existing", plannedItemId: 999 },
        change: { kind: "end" },
        effectiveDate: "2027-03-01",
      },
      loadFormLookups(db),
    );

    expect(values).toMatchObject({ target: "new", accountId: String(accountId), change: "amount" });
  });
  describe("loans and savings goals", () => {
    const lookups = () => loadFormLookups(db);
    const savings = (name: string, openingBalance: number, overrides = {}) =>
      createAccount(db, {
        name,
        kind: "savings",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance,
        ...overrides,
      }).id;
    const loanForm = (values: Record<string, string> = {}) =>
      purchaseForm({
        label: "Car loan",
        principal: "12000",
        months: "48",
        annualRate: "4.90",
        receivedOn: "2027-01-15",
        accountId: String(accountId),
        categoryId: "",
        principalArrives: "on",
        principalAccountId: String(accountId),
        ...values,
      });
    // DOMAIN D8: a Livret Jeune near its ceiling overflows into a Livret A.
    const livrets = (livretA: number) => {
      const a = savings("Livret A", livretA, { depositCeiling: 2_295_000 });
      const jeune = savings("Livret Jeune", 150_000, {
        depositCeiling: 160_000,
        overflowAccountId: a,
      });
      return { a, jeune };
    };
    const goalForm = (savingsAccountId: number, values: Record<string, string> = {}) =>
      purchaseForm({
        label: "Holidays",
        sourceAccountId: String(accountId),
        savingsAccountId: String(savingsAccountId),
        firstTransferDate: "2027-01-15",
        mode: "target",
        amount: "",
        endDate: "",
        targetAmount: "3000",
        targetDate: "2027-03-15",
        ...values,
      });

    it("adds a loan and shows its regular payment", async () => {
      await expect(addModificationAction(scenarioId, "loan", null, loanForm())).rejects.toThrow(
        `redirect:/simulations/${scenarioId}`,
      );

      const [stored] = getScenario(db, scenarioId).modifications;
      expect(stored).toMatchObject({
        label: "Car loan",
        type: "loan",
        parameters: {
          principal: 1_200_000,
          months: 48,
          annualRateBp: 490,
          receivedOn: "2027-01-15",
          paymentAccountId: accountId,
          principalAccountId: accountId,
          categoryId: null,
        },
      });
      expect(rowsOf()).toMatchObject([
        {
          typeText: "Loan",
          summary: "€12,000.00 over 48 months at 4.90 %, received Jan 15, 2027, paid from Checking",
          problems: [],
        },
      ]);

      const values = {
        label: "Car loan",
        ...formOf("loan")?.valuesOf(stored?.parameters, lookups()),
      };
      const markup = renderForm(LoanFields, values, { lookups: lookups(), today: TODAY });
      expect(markup).toContain("Regular payment");
      expect(markup).toContain("€275.81");
      expect(markup).toContain("48, from Feb 15, 2027");
      expect(markup).toContain("€275.71");
      expect(markup).toContain("€1,238.78");
      expect(markup).toContain('aria-live="polite"');

      const waiting = renderForm(
        LoanFields,
        { ...values, months: "" },
        { lookups: lookups(), today: TODAY },
      );
      expect(waiting).not.toContain("€275.81");
      expect(waiting).toContain("to see the payment.");
    });

    it("reads 5.25 percent as 525 basis points and refuses a third decimal", async () => {
      for (const annualRate of ["5.255", "100.01", "5%", "-1"])
        await expect(
          addModificationAction(scenarioId, "loan", null, loanForm({ annualRate })),
        ).resolves.toMatchObject({ field: "annualRate", message: "modificationRateInvalid" });
      expect(labels()).toEqual([]);

      await expect(
        addModificationAction(
          scenarioId,
          "loan",
          null,
          loanForm({ annualRate: "5,25", principalArrives: "", principalAccountId: "999" }),
        ),
      ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
      expect(getScenario(db, scenarioId).modifications[0]?.parameters).toMatchObject({
        annualRateBp: 525,
        principalAccountId: null,
      });
    });

    it("refuses a principal too large for its schedule on its field", async () => {
      await expect(
        addModificationAction(
          scenarioId,
          "loan",
          null,
          loanForm({ principal: "90000000000000", annualRate: "100" }),
        ),
      ).resolves.toMatchObject({ field: "principal", message: "amountTooLarge" });
      expect(labels()).toEqual([]);
    });

    it("adds a target goal and shows the monthly amount computed", async () => {
      const { jeune } = livrets(0);

      // The draft is evaluated at its place: last while it is new, at its own once saved.
      const preview = await previewSavingsGoalAction(scenarioId, null, null, goalForm(jeune));
      expect(preview).toMatchObject({
        kind: "result",
        status: "reached",
        monthlyAmount: 50_000,
        transferCount: 3,
        firstDate: "2027-01-15",
        lastDate: "2027-03-15",
        unplacedTotal: 0,
      });

      await expect(
        addModificationAction(scenarioId, "savings_goal", null, goalForm(jeune)),
      ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
      const [stored] = getScenario(db, scenarioId).modifications;
      expect(stored?.parameters).toEqual({
        sourceAccountId: accountId,
        savingsAccountId: jeune,
        firstTransferDate: "2027-01-15",
        mode: { kind: "target", targetAmount: 300_000, targetDate: "2027-03-15" },
      });
      await expect(
        previewSavingsGoalAction(scenarioId, stored!.id, null, goalForm(jeune)),
      ).resolves.toEqual(preview);
      // A target date on the day of the first transfer is accepted (owner, 7 Dec 2026).
      await expect(
        previewSavingsGoalAction(
          scenarioId,
          null,
          null,
          goalForm(jeune, { targetDate: "2027-01-15" }),
        ),
      ).resolves.toMatchObject({ kind: "result", transferCount: 1 });
      // Past the longest horizon of a comparison, the search is not run while typing.
      await expect(
        previewSavingsGoalAction(
          scenarioId,
          null,
          null,
          goalForm(jeune, { targetDate: "2037-01-15" }),
        ),
      ).resolves.toEqual({ kind: "incomplete" });

      const values = {
        label: "Holidays",
        ...formOf("savings_goal")?.valuesOf(stored?.parameters, lookups()),
      };
      const markup = renderForm(SavingsGoalFields, values, {
        lookups: lookups(),
        today: TODAY,
        goalPreview: preview,
      });
      expect(markup).toContain("Monthly amount needed");
      expect(markup).toContain('<span class="sr-only">, estimate</span>');
      expect(flat(markup)).toContain("€500.00 a month");
      expect(markup).toContain(
        "3 transfers, from Jan 15, 2027 to Mar 15, 2027, from today’s balances and estimates.",
      );
    });

    it("shows that a goal cannot be reached", async () => {
      const { jeune } = livrets(2_290_000);
      const typed = goalForm(jeune, { targetAmount: "30000" });

      const preview = await previewSavingsGoalAction(scenarioId, null, null, typed);
      expect(preview).toMatchObject({ kind: "result", status: "unreachable", transferCount: 0 });

      const markup = renderForm(
        SavingsGoalFields,
        Object.fromEntries([...typed].map(([name, value]) => [name, String(value)])),
        { lookups: lookups(), today: TODAY, goalPreview: preview },
      );
      expect(flat(markup)).toContain(
        "Unreachable: the ceilings of Livret Jeune and its overflow accounts stay below €30,000.00.",
      );
      expect(markup).not.toContain("a month");

      // A target date before the first transfer is refused on its field.
      await expect(
        addModificationAction(
          scenarioId,
          "savings_goal",
          null,
          goalForm(jeune, { targetDate: "2027-01-14" }),
        ),
      ).resolves.toMatchObject({
        field: "targetDate",
        message: "modificationTargetDateBeforeFirstTransfer",
      });
    });

    it("the savings account select lists savings accounts only", async () => {
      const { a, jeune } = livrets(0);
      const values = formOf("savings_goal")!.emptyValues(lookups(), TODAY);
      const markup = renderForm(
        SavingsGoalFields,
        { ...values, label: "" },
        { lookups: lookups(), today: TODAY },
      );
      const select = /<select[^>]*name="savingsAccountId"[^>]*>(.*?)<\/select>/s.exec(markup)?.[1];
      expect(select).toContain(`value="${a}"`);
      expect(select).toContain(`value="${jeune}"`);
      expect(select).not.toContain(`value="${accountId}"`);

      // The server refuses a current account, and the source account itself.
      for (const [source, target] of [
        [accountId, accountId],
        [jeune, jeune],
      ] as const)
        await expect(
          addModificationAction(
            scenarioId,
            "savings_goal",
            null,
            goalForm(target, { sourceAccountId: String(source) }),
          ),
        ).resolves.toMatchObject({
          field: "savingsAccountId",
          message: "modificationSavingsAccountRequired",
        });
      expect(labels()).toEqual([]);
    });

    it("a new goal inside a life event is evaluated as its last child", async () => {
      // Room for 100.00 only: the goal evaluated first takes it.
      const jeune = savings("Livret Jeune", 150_000, { depositCeiling: 160_000 });
      const event = addModification(db, scenarioId, {
        type: "life_event",
        label: "Moving house",
        parameters: {},
      });
      addModification(db, scenarioId, {
        type: "savings_goal",
        label: "Other goal",
        parameters: {
          sourceAccountId: accountId,
          savingsAccountId: jeune,
          firstTransferDate: "2027-01-15",
          mode: { kind: "monthly", amount: 10_000, endDate: null },
        },
      });
      const typed = goalForm(jeune, { targetAmount: "1600", targetDate: "2027-01-15" });

      await expect(
        previewSavingsGoalAction(scenarioId, null, event.id, typed),
      ).resolves.toMatchObject({ kind: "result", status: "reached", transferCount: 1 });
      // At the end of the scenario, the other goal fills the ceiling first: nothing is left to do.
      await expect(previewSavingsGoalAction(scenarioId, null, null, typed)).resolves.toMatchObject({
        kind: "result",
        status: "alreadyReached",
      });
    });
  });

  describe("interest projections", () => {
    const savingsAccount = () =>
      createAccount(db, {
        name: "Savings A",
        kind: "savings",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 500_000,
      }).id;
    const interestForm = (values: Record<string, string> = {}) =>
      purchaseForm({
        label: "Savings A interest",
        accountId: "",
        annualRate: "2.40",
        frequency: "monthly",
        startDate: "2026-12-01",
        ...values,
      });

    it("adds an interest projection on a savings account", async () => {
      const savings = savingsAccount();

      await expect(
        addModificationAction(
          scenarioId,
          "interest_projection",
          null,
          interestForm({ accountId: String(savings) }),
        ),
      ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);

      const [stored] = getScenario(db, scenarioId).modifications;
      expect(stored).toMatchObject({
        label: "Savings A interest",
        type: "interest_projection",
        parameters: {
          accountId: savings,
          annualRateBp: 240,
          frequency: "monthly",
          startDate: "2026-12-01",
        },
      });
      expect(rowsOf()).toMatchObject([
        {
          typeText: "Interest projection",
          summary: "2.40 % a year on Savings A, credited monthly, from Dec 1, 2026",
          problems: [],
        },
      ]);

      const values = {
        label: "Savings A interest",
        ...formOf("interest_projection")?.valuesOf(stored?.parameters, loadFormLookups(db)),
      };
      expect(values).toMatchObject({ accountId: String(savings), annualRate: "2.4" });
      const markup = renderForm(InterestProjectionFields, values, {
        lookups: loadFormLookups(db),
        today: TODAY,
      });
      const select = /<select[^>]*name="accountId"[^>]*>(.*?)<\/select>/s.exec(markup)?.[1];
      expect(select).toContain(`value="${savings}"`);
      expect(select).not.toContain(`value="${accountId}"`);
      expect(markup).toContain("Interest stays an estimate");
    });

    it("refuses an interest projection on a checking account", async () => {
      savingsAccount();

      await expect(
        addModificationAction(
          scenarioId,
          "interest_projection",
          null,
          interestForm({ accountId: String(accountId) }),
        ),
      ).resolves.toMatchObject({
        field: "accountId",
        message: "modificationInterestAccountRequired",
      });
      expect(labels()).toEqual([]);
    });

    it("refuses a start date that is today, and a rate above 100 percent", async () => {
      const savings = String(savingsAccount());
      for (const [values, field] of [
        [{ startDate: TODAY }, "startDate"],
        [{ annualRate: "100.01" }, "annualRate"],
        [{ frequency: "weekly" }, "frequency"],
      ] as const)
        await expect(
          addModificationAction(
            scenarioId,
            "interest_projection",
            null,
            interestForm({ accountId: savings, ...values }),
          ),
        ).resolves.toMatchObject({ field });
      expect(labels()).toEqual([]);
    });
  });
  describe("category budget changes", () => {
    let food: number;
    const budgetForm = (values: Record<string, string> = {}) =>
      purchaseForm({
        label: "Groceries in Lyon",
        accountId: String(accountId),
        categoryId: String(food),
        startMonth: "2027-01",
        change: "percent",
        direction: "lower",
        percent: "20",
        monthlyAmount: "",
        ...values,
      });
    const add = (values: Record<string, string> = {}) =>
      addModificationAction(scenarioId, "category_budget_change", null, budgetForm(values));
    const storedChange = () => getScenario(db, scenarioId).modifications.at(-1)?.parameters;
    const renderBudget = (values: Record<string, string>) =>
      renderForm(
        CategoryBudgetChangeFields,
        { label: "Groceries", ...values },
        { lookups: loadFormLookups(db), today: TODAY, estimates: loadLineEstimates(db, TODAY) },
      );

    beforeEach(() => {
      food = createCategory(db, { name: "Food" }).id;
      // Three complete months before today (window of 3): 1,236.00 in all, 412.00 a month.
      for (const [date, amount] of [
        ["2026-08-12", -40_000],
        ["2026-09-12", -42_000],
        ["2026-10-12", -41_600],
      ] as const)
        createTransaction(db, {
          accountId,
          date,
          amount,
          kind: "expense",
          label: "Groceries",
          categoryId: food,
        });
    });

    it("adds a -20 percent change and stores -2000 basis points", async () => {
      await expect(add({ monthlyAmount: "999" })).rejects.toThrow(
        `redirect:/simulations/${scenarioId}`,
      );

      const [stored] = getScenario(db, scenarioId).modifications;
      expect(stored).toMatchObject({
        type: "category_budget_change",
        parameters: {
          accountId,
          categoryId: food,
          startMonth: "2027-01",
          change: { kind: "percent", basisPoints: -2000 },
        },
      });
      expect(rowsOf()).toMatchObject([
        {
          typeText: "Category budget change",
          summary: "Food, Checking, lower by 20.00 % from January 2027",
          problems: [],
        },
      ]);
      expect(
        formOf("category_budget_change")?.valuesOf(stored?.parameters, loadFormLookups(db)),
      ).toMatchObject({ change: "percent", direction: "lower", percent: "20" });
    });

    it("refuses a lower percent above 100", async () => {
      for (const percent of ["100.01", "150", "-20", "20.001"])
        await expect(add({ percent })).resolves.toMatchObject({
          field: "percent",
          message: "modificationPercentLowerInvalid",
        });
      expect(labels()).toEqual([]);

      await expect(add({ percent: "100" })).rejects.toThrow("redirect:");
      expect(storedChange()).toMatchObject({ change: { basisPoints: -10_000 } });
    });

    it("raises by 1000 percent at most and stores a lower of 0 as 0", async () => {
      await expect(add({ direction: "raise", percent: "1000.01" })).resolves.toMatchObject({
        field: "percent",
        message: "modificationPercentRaiseInvalid",
      });
      await expect(add({ direction: "raise", percent: "1000" })).rejects.toThrow("redirect:");
      expect(storedChange()).toMatchObject({ change: { basisPoints: 100_000 } });
      await expect(add({ direction: "raise", percent: "10,5" })).rejects.toThrow("redirect:");
      expect(storedChange()).toMatchObject({ change: { basisPoints: 1_050 } });

      await expect(add({ percent: "0" })).rejects.toThrow("redirect:");
      const change = (storedChange() as { change: { basisPoints: number } }).change;
      expect(Object.is(change.basisPoints, 0)).toBe(true);
      // Zero is shown as Lower on edit, so the summary says lower too.
      expect(rowsOf().map(({ summary }) => summary)).toEqual([
        "Food, Checking, raise by 1,000.00 % from January 2027",
        "Food, Checking, raise by 10.50 % from January 2027",
        "Food, Checking, lower by 0.00 % from January 2027",
      ]);
      await expect(add({ direction: "sideways" })).resolves.toMatchObject({ field: "direction" });
    });

    it("stores a new monthly amount of zero on the uncategorized line", async () => {
      await expect(
        add({ categoryId: "", change: "amount", monthlyAmount: "0", percent: "abc" }),
      ).rejects.toThrow("redirect:");

      expect(storedChange()).toEqual({
        accountId,
        categoryId: null,
        startMonth: "2027-01",
        change: { kind: "amount", monthlyAmount: 0 },
      });
      expect(rowsOf()[0]?.summary).toBe("Uncategorized, Checking, €0.00 a month from January 2027");
      await expect(add({ change: "amount", monthlyAmount: "-5" })).resolves.toMatchObject({
        field: "monthlyAmount",
      });
    });

    it("refuses a start month outside this month and the next 24", async () => {
      for (const startMonth of ["2026-10", "2028-12", "2027-13", ""])
        await expect(add({ startMonth })).resolves.toMatchObject({
          field: "startMonth",
          message: "modificationStartMonthInvalid",
        });
      expect(labels()).toEqual([]);
      await expect(add({ startMonth: "2026-11" })).rejects.toThrow("redirect:");
      await expect(add({ startMonth: "2028-11" })).rejects.toThrow("redirect:");
    });

    it("shows the current estimate of the line", () => {
      const transport = createCategory(db, { name: "Transport" }).id;
      const gifts = createCategory(db, { name: "Gifts" }).id;
      setEstimateOverride(db, { accountId, categoryId: transport, monthlyAmount: 30_000 });
      const young = createAccount(db, {
        name: "New card",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-11-10",
        openingBalance: 0,
      }).id;
      const values = formOf("category_budget_change")!.emptyValues(loadFormLookups(db), TODAY);

      const average = renderBudget({ ...values, categoryId: String(food) });
      expect(flat(average)).toContain("Current estimate: −€412.00 a month (3 months)");
      expect(average).toContain('aria-live="polite"');
      expect(average).not.toContain("holo");
      expect(flat(renderBudget({ ...values, categoryId: String(transport) }))).toContain(
        "Current estimate: −€300.00 a month (override)",
      );
      expect(renderBudget({ ...values, categoryId: String(gifts) })).toContain(
        "No estimate: no spending on this line.",
      );
      // A line whose average rounds to zero produces no estimate (D1).
      const parking = createCategory(db, { name: "Parking" }).id;
      createTransaction(db, {
        accountId,
        date: "2026-08-12",
        amount: -1,
        kind: "expense",
        label: "Parking",
        categoryId: parking,
      });
      expect(renderBudget({ ...values, categoryId: String(parking) })).toContain(
        "No estimate: no spending on this line.",
      );
      expect(
        renderBudget({ ...values, accountId: String(young), categoryId: String(food) }),
      ).toContain("No estimate yet: not enough history.");

      const categories = /<select[^>]*name="categoryId"[^>]*>(.*?)<\/select>/s.exec(average)?.[1];
      expect(categories).toMatch(/Food.*Uncategorized<\/option>$/s);
      const months = /<select[^>]*name="startMonth"[^>]*>(.*?)<\/select>/s.exec(average)?.[1];
      expect(months?.match(/<option/g)).toHaveLength(25);
      expect(months).toMatch(/^<option value="2026-11"[^>]*>November 2026<\/option>/);
      expect(months).toContain('<option value="2028-11">November 2028</option>');
      // Before the page is interactive, both changes are in the form.
      expect(average).toContain('name="percent"');
      expect(average).toContain('name="monthlyAmount"');
      expect(average).toContain('name="direction"');
    });

    it("edits a change whose start month has passed on the month of today", () => {
      const values = formOf("category_budget_change")!.valuesOf(
        {
          accountId,
          categoryId: food,
          startMonth: "2026-09",
          change: { kind: "amount", monthlyAmount: 25_000 },
        },
        loadFormLookups(db),
      );
      expect(values).toMatchObject({ change: "amount", monthlyAmount: "250.00" });

      const markup = renderBudget(values);
      expect(markup).toMatch(/<option value="2026-11" selected="">/);
      expect(markup).not.toContain('value="2026-09"');
    });
  });

  describe("life events", () => {
    const lifeEvent = (label = "Moving house") =>
      addModification(db, scenarioId, { type: "life_event", label, parameters: {} });
    const child = (parentId: number, label: string) =>
      addModification(db, scenarioId, {
        type: "one_off_purchase",
        label,
        parentId,
        parameters: { accountId, date: "2027-01-15", amount: 120_000, categoryId: null },
      });
    const vanForm = () =>
      purchaseForm({
        label: "Van",
        accountId: String(accountId),
        date: "2027-01-15",
        amount: "300",
        categoryId: "",
      });
    const childrenOf = (parentId: number) =>
      getScenario(db, scenarioId)
        .modifications.filter((modification) => modification.parentId === parentId)
        .map(({ label }) => label);

    it("adds a life event, then a one-off purchase inside it", async () => {
      const markup = renderForm(
        LifeEventFields,
        { label: "" },
        { lookups: loadFormLookups(db), today: TODAY },
      );
      expect(markup).toContain(
        "A life event groups 1 to 20 modifications that apply together. Add them from the scenario page.",
      );

      await expect(
        addModificationAction(
          scenarioId,
          "life_event",
          null,
          purchaseForm({ label: "Moving house" }),
        ),
      ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
      const [event] = getScenario(db, scenarioId).modifications;
      expect(event).toMatchObject({ type: "life_event", label: "Moving house", parameters: {} });

      await expect(
        addToLifeEventAction(scenarioId, event!.id, "one_off_purchase", null, vanForm()),
      ).rejects.toThrow(`redirect:/simulations/${scenarioId}`);
      expect(childrenOf(event!.id)).toEqual(["Van"]);
      expect(rowsOf()).toMatchObject([
        {
          label: "Moving house",
          typeText: "Life event",
          summary: "1 modification",
          problems: [],
          children: [{ label: "Van", typeText: "One-off purchase" }],
        },
      ]);

      // The server checks the parent again: not a life event, another scenario, or a nested event.
      const sofa = purchase("Sofa");
      await expect(
        addToLifeEventAction(scenarioId, sofa.id, "one_off_purchase", null, vanForm()),
      ).resolves.toMatchObject({ message: "modificationParentNotLifeEvent" });
      const other = createScenario(db, "Other", "2026-11-01").id;
      await expect(
        addToLifeEventAction(other, event!.id, "one_off_purchase", null, vanForm()),
      ).resolves.toMatchObject({ message: "modificationMissing" });
      await expect(
        addToLifeEventAction(scenarioId, event!.id, "life_event", null, vanForm()),
      ).resolves.toMatchObject({ message: "lifeEventNested" });
      // A forged parent that is no id, or none at all, is never added at the top level.
      for (const parentId of [null, Number.NaN, "1"])
        await expect(
          addToLifeEventAction(scenarioId, parentId as number, "one_off_purchase", null, vanForm()),
        ).resolves.toMatchObject({ message: "modificationMissing" });
      expect(childrenOf(event!.id)).toEqual(["Van"]);
    });

    it("the menu of a life event has no Life event", () => {
      const event = lifeEvent();
      child(event.id, "Van");

      const [row] = rowsOf();
      expect(row?.addItems?.map(({ href }) => href)).toEqual(
        [
          "subscription_change",
          "one_off_purchase",
          "loan",
          "income_change",
          "savings_goal",
          "interest_projection",
          "category_budget_change",
        ].map(
          (type) => `/simulations/${scenarioId}/modifications/new?type=${type}&parent=${event.id}`,
        ),
      );
      expect(row?.children[0]?.addItems).toBeNull();

      const markup = render(createElement(ModificationList, { isDraft: true, rows: rowsOf() }));
      expect(markup).toContain('Add to this event<span class="sr-only">, Moving house</span>');
      expect(markup).not.toContain("type=life_event");
      // Only the menu of the page carries the id the focus returns to after a delete.
      expect(markup).not.toContain('id="add-modification"');
    });

    it("moving a child keeps it inside its event", async () => {
      const event = lifeEvent();
      const van = child(event.id, "Van");
      const boxes = child(event.id, "Boxes");
      purchase("Sofa");

      await moveModificationAction(boxes.id, "up");
      expect(childrenOf(event.id)).toEqual(["Boxes", "Van"]);
      // Already last among its siblings: it does not leave the event.
      await moveModificationAction(van.id, "down");
      expect(childrenOf(event.id)).toEqual(["Boxes", "Van"]);
      expect(labels()).toEqual(["Moving house", "Boxes", "Van", "Sofa"]);

      const markup = render(createElement(ModificationList, { isDraft: true, rows: rowsOf() }));
      expect(markup).not.toContain('aria-label="Move Boxes up"');
      expect(markup).toContain('aria-label="Move Boxes down"');
      expect(markup).not.toContain('aria-label="Move Van down"');
    });

    it("deleting the event deletes its children after confirmation", async () => {
      const event = lifeEvent();
      child(event.id, "Van");
      child(event.id, "Boxes");

      const [row] = rowsOf();
      expect(row?.deleteMessage).toBe(
        "The life event and its 2 modifications are deleted from Buy a car.",
      );
      expect(labels()).toHaveLength(3);

      await deleteModificationAction(event.id);

      expect(labels()).toEqual([]);
      expect(flashed()).toMatchObject({ kind: "success", ref: { key: "modificationDeleted" } });
    });

    it("a 21st child is refused", async () => {
      const event = lifeEvent();
      for (let index = 1; index < 20; index += 1) child(event.id, `Item ${index}`);
      expect(rowsOf()[0]?.addItems).not.toBeNull();
      child(event.id, "Item 20");

      // At 20 the menu disappears, and the server refuses a forged 21st.
      expect(rowsOf()[0]?.addItems).toBeNull();
      const markup = render(createElement(ModificationList, { isDraft: true, rows: rowsOf() }));
      expect(markup).not.toContain("Add to this event");
      await expect(
        addToLifeEventAction(scenarioId, event.id, "one_off_purchase", null, vanForm()),
      ).resolves.toMatchObject({ message: "lifeEventFull" });
      expect(childrenOf(event.id)).toHaveLength(20);
    });
  });
});
