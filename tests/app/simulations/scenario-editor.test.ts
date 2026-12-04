import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import {
  addModificationAction,
  deleteModificationAction,
  moveModificationAction,
  updateModificationAction,
} from "../../../src/app/simulations/[id]/modification-actions";
import type { ModificationType } from "../../../src/domain/modification";
import {
  AddModificationMenu,
  ModificationList,
} from "../../../src/app/simulations/[id]/modification-list";
import {
  addMenuItems,
  modificationRows,
  PlannedItemsCreated,
  type EditorTranslate,
} from "../../../src/app/simulations/[id]/scenario-view";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { createAccount } from "../../../src/ledger/accounts";
import { addModification, createScenario, getScenario } from "../../../src/ledger/scenarios";
import { getComparison } from "../../../src/ledger/simulation";
import { accounts, modifications, scenarios } from "../../../src/storage/schema";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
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
      accounts: [{ id: accountId, name: "Checking", currency: "EUR", archived: false }],
      categories: [],
      t,
      locale: "en",
    });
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
    // A type without a form, or no type at all.
    for (const type of ["loan", "__proto__"])
      await expect(
        addModificationAction(scenarioId, type as ModificationType, null, typed()),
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
        }),
      ]),
    );

    expect(markup).toContain("Sofa");
    expect(markup).not.toMatch(/aria-label="(Move|Edit|Delete) Sofa/);
    expect(markup).not.toContain("<form");
    expect(markup).toContain('href="/planned/7/edit"');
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

  it("the menu lists only the types whose form exists", () => {
    const markup = render(
      createElement(AddModificationMenu, { items: addMenuItems(scenarioId, t) }),
    );

    expect(markup).toContain(
      `href="/simulations/${scenarioId}/modifications/new?type=one_off_purchase"`,
    );
    expect(markup).toContain("One-off purchase");
    expect(markup).toContain("<details");
    expect(markup).not.toMatch(/Loan|Life event|Savings goal|Subscription change/);
  });
});
