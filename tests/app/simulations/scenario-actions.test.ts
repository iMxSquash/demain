import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import { decodeFlash, FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import {
  createScenarioAction,
  deleteScenarioAction,
  duplicateScenarioAction,
  renameScenarioAction,
} from "../../../src/app/simulations/actions";
import { createAccount } from "../../../src/ledger/accounts";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import {
  addModification,
  createScenario,
  getScenario,
  listScenarios,
} from "../../../src/ledger/scenarios";
import { plannedItems, scenarios } from "../../../src/storage/schema";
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
vi.mock("next-intl/server", () => ({
  getTimeZone: async () => "UTC",
  // The real English messages: the copy name comes from the translation file.
  getTranslations: async (namespace: string) => {
    const t = createTranslator({
      locale: "en",
      messages: en,
      namespace: namespace as "simulations",
      onError: (error) => {
        throw error;
      },
    });
    return (key: string, values?: Record<string, string>) => t(key as "copyName", values);
  },
}));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: holder.refreshData }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

function nameForm(name: string): FormData {
  const form = new FormData();
  form.set("name", name);
  return form;
}

describe("scenario actions", () => {
  let dataDir: string;
  let db: AppDatabase;

  const flashed = () => decodeFlash(holder.jar.get(FLASH_COOKIE));
  const names = () => listScenarios(db).map(({ name }) => name);

  beforeEach(() => {
    holder.jar.clear();
    holder.refreshData.mockClear();
    holder.requireSession.mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("creates a scenario and redirects to its editor", async () => {
    await expect(createScenarioAction(null, nameForm("  Buy a car  "))).rejects.toThrow(
      /^redirect:\/simulations\/\d+$/,
    );

    const [created] = listScenarios(db);
    expect(created).toMatchObject({ name: "Buy a car", status: "draft" });
    await expect(createScenarioAction(null, nameForm("Other"))).rejects.toThrow(
      `redirect:/simulations/${(created?.id ?? 0) + 1}`,
    );
    expect(holder.requireSession).toHaveBeenCalled();
    expect(holder.refreshData).toHaveBeenCalledTimes(2);
  });

  it.each(["", "   ", "x".repeat(81)])(
    "refuses an empty name on its field: %j, and keeps what was typed",
    async (typed) => {
      const state = await createScenarioAction(null, nameForm(typed));

      expect(state).toEqual({ field: "name", message: "scenarioNameInvalid", name: typed });
      expect(names()).toEqual([]);
      expect(holder.refreshData).not.toHaveBeenCalled();
    },
  );

  it("renames and duplicates a scenario", async () => {
    const { id } = createScenario(db, "Buy a car", "2026-11-01");
    const lifeEvent = addModification(db, id, {
      type: "life_event",
      label: "Move out",
      parameters: {},
    });
    addModification(db, id, {
      type: "one_off_purchase",
      label: "Sofa",
      parameters: { accountId: 1, date: "2027-01-10", amount: 50_000, categoryId: null },
      parentId: lifeEvent.id,
    });

    await expect(renameScenarioAction(id, null, nameForm(" New car "))).resolves.toBeNull();
    expect(names()).toEqual(["New car"]);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "scenarioRenamed" } });

    const copyId = id + 1;
    await expect(duplicateScenarioAction(id)).rejects.toThrow(`redirect:/simulations/${copyId}`);
    const copy = getScenario(db, copyId);
    expect(copy).toMatchObject({ name: "New car (copy)", status: "draft" });
    expect(copy.modifications.map(({ label }) => label)).toEqual(["Move out", "Sofa"]);
    expect(flashed()).toMatchObject({
      kind: "success",
      ref: { key: "scenarioDuplicated", values: { name: "New car (copy)" } },
    });
    expect(holder.refreshData).toHaveBeenCalledTimes(2);
  });

  it("refuses an invalid new name on its field and keeps what was typed", async () => {
    const { id } = createScenario(db, "Buy a car", "2026-11-01");

    const state = await renameScenarioAction(id, null, nameForm(" "));

    expect(state).toEqual({ field: "name", message: "scenarioNameInvalid", name: " " });
    expect(names()).toEqual(["Buy a car"]);
    expect(holder.refreshData).not.toHaveBeenCalled();
  });

  it("refuses to rename a validated scenario with a notice on no field", async () => {
    const { id } = createScenario(db, "Phone plan", "2026-11-01");
    db.update(scenarios).set({ status: "validated", validatedAt: "2026-11-12" }).run();

    const state = await renameScenarioAction(id, null, nameForm("Other"));

    expect(state).toEqual({ message: "scenarioValidated", name: "Other" });
    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "scenarioValidated" } });
    expect(names()).toEqual(["Phone plan"]);
    expect(holder.refreshData).not.toHaveBeenCalled();
  });

  it("tells a copy name over 80 characters and creates nothing", async () => {
    const { id } = createScenario(db, "x".repeat(80), "2026-11-01");

    await expect(duplicateScenarioAction(id)).resolves.toBeUndefined();

    expect(listScenarios(db)).toHaveLength(1);
    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "scenarioNameInvalid" } });
  });

  it("deletes a scenario after confirmation and keeps its planned items", async () => {
    const accountId = createAccount(db, {
      name: "Checking",
      kind: "checking",
      currency: "EUR",
      openingDate: "2026-01-01",
      openingBalance: 100_000,
    }).id;
    const { id } = createScenario(db, "Phone plan", "2026-11-01");
    const item = createPlannedItem(
      db,
      {
        name: "Phone",
        kind: "expense",
        accountId,
        startDate: "2027-01-05",
        repetition: { kind: "monthly_on_day", day: 5 },
        amount: -1_500,
      },
      { sourceScenarioId: id },
    );

    await expect(deleteScenarioAction(id)).resolves.toBeUndefined();

    expect(names()).toEqual([]);
    expect(
      db
        .select({ id: plannedItems.id, source: plannedItems.sourceScenarioId })
        .from(plannedItems)
        .all(),
    ).toEqual([{ id: item.id, source: null }]);
    expect(flashed()).toMatchObject({ kind: "success", ref: { key: "scenarioDeleted" } });
    expect(holder.refreshData).toHaveBeenCalledOnce();
  });

  it.each([
    ["duplicating", duplicateScenarioAction],
    ["deleting", deleteScenarioAction],
  ])("says that the scenario is missing when %s an unknown id", async (_, action) => {
    await expect(action(9999)).resolves.toBeUndefined();

    expect(flashed()).toMatchObject({ kind: "error", ref: { key: "scenarioMissing" } });
    expect(holder.refreshData).not.toHaveBeenCalled();
  });

  it("every action calls refreshData once after writing", async () => {
    const { id } = createScenario(db, "Buy a car", "2026-11-01");
    const writes: [string, () => Promise<unknown>][] = [
      ["create", () => createScenarioAction(null, nameForm("Move out")).catch(() => undefined)],
      ["rename", () => renameScenarioAction(id, null, nameForm("New car"))],
      ["duplicate", () => duplicateScenarioAction(id).catch(() => undefined)],
      ["delete", () => deleteScenarioAction(id)],
    ];

    const counts = [];
    for (const [name, write] of writes) {
      holder.refreshData.mockClear();
      await write();
      counts.push([name, holder.refreshData.mock.calls.length]);
    }

    expect(counts).toEqual([
      ["create", 1],
      ["rename", 1],
      ["duplicate", 1],
      ["delete", 1],
    ]);
  });

  it("changes nothing without a session", async () => {
    const { id } = createScenario(db, "Buy a car", "2026-11-01");
    holder.requireSession.mockRejectedValue(new Error("redirect:/login"));

    await expect(createScenarioAction(null, nameForm("Other"))).rejects.toThrow("redirect:/login");
    await expect(renameScenarioAction(id, null, nameForm("Other"))).rejects.toThrow(
      "redirect:/login",
    );
    await expect(duplicateScenarioAction(id)).rejects.toThrow("redirect:/login");
    await expect(deleteScenarioAction(id)).rejects.toThrow("redirect:/login");

    expect(names()).toEqual(["Buy a car"]);
    holder.requireSession.mockReset();
  });
});
