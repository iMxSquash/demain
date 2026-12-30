import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { refreshData } from "../../../src/app/data-cache";
import { FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { createRuleAction, updateRuleAction } from "../../../src/app/rules/actions";
import { createCategory } from "../../../src/ledger/categories";
import {
  createRule,
  deleteRule,
  listRules,
  type NewRule,
} from "../../../src/ledger/categorization-rules";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ db: null as unknown, jar: new Map<string, string>() }));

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
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));
vi.mock("../../../src/app/data-cache", () => ({ refreshData: vi.fn() }));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));
vi.mock("../../../src/storage/with-database", () => ({
  withDatabase: <T>(work: (db: AppDatabase) => T): T => work(holder.db as AppDatabase),
}));

function formOf(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(fields)) formData.set(key, value);
  return formData;
}

describe("the rule form actions", () => {
  let dataDir: string;
  let db: AppDatabase;
  let categoryId: number;
  let typed: { operator: string; value: string; accountId: string; categoryId: string };

  beforeEach(() => {
    holder.jar.clear();
    vi.mocked(refreshData).mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
    categoryId = createCategory(db, { name: "Groceries" }).id;
    typed = {
      operator: "equals",
      value: "Bakery",
      accountId: "",
      categoryId: String(categoryId),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const storedRule = (): NewRule => ({ operator: "contains", value: "shop", categoryId });
  const flash = () => holder.jar.get(FLASH_COOKIE) ?? "";

  // The two actions share the reading of the form and its refusals.
  const actions = [
    { name: "create", run: (form: FormData) => createRuleAction(null, form) },
    {
      name: "update",
      run: (form: FormData) => updateRuleAction(createRule(db, storedRule()).id, null, form),
    },
  ];

  it("creates a rule and tells it in a toast", async () => {
    expect(await createRuleAction(null, formOf(typed))).toBeNull();

    expect(listRules(db)).toEqual([
      expect.objectContaining({ operator: "equals", value: "Bakery", accountId: null, categoryId }),
    ]);
    expect(flash()).toContain("ruleCreated");
    expect(refreshData).toHaveBeenCalledOnce();
  });

  it("saves an edited rule, then goes back to the list with a toast", async () => {
    const rule = createRule(db, storedRule());

    await expect(updateRuleAction(rule.id, null, formOf(typed))).rejects.toThrow("redirect /rules");

    expect(listRules(db)).toEqual([{ ...rule, operator: "equals", value: "Bakery" }]);
    expect(flash()).toContain("ruleSaved");
    expect(refreshData).toHaveBeenCalledOnce();
  });

  it.each(actions)("$name: sends a blank text back on its field", async ({ run }) => {
    const values = { ...typed, value: " " };

    expect(await run(formOf(values))).toEqual({
      field: "value",
      message: "ruleValueRequired",
      values,
    });
    expect(refreshData).not.toHaveBeenCalled();
  });

  it.each(actions)("$name: names the field of a category or account gone", async ({ run }) => {
    expect(await run(formOf({ ...typed, categoryId: "999" }))).toMatchObject({
      field: "categoryId",
      message: "categoryGone",
    });
    expect(await run(formOf({ ...typed, accountId: "999" }))).toMatchObject({
      field: "accountId",
      message: "ruleAccountUnknown",
    });
  });

  it.each(actions)("$name: tells an unexpected failure and logs it", async ({ run }) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const form = formOf(typed);
    db.$client.exec(
      `CREATE TRIGGER refuse_insert BEFORE INSERT ON categorization_rules WHEN NEW.value = 'Bakery'
         BEGIN SELECT RAISE(ABORT, 'refused'); END;
       CREATE TRIGGER refuse_update BEFORE UPDATE ON categorization_rules
         BEGIN SELECT RAISE(ABORT, 'refused'); END;`,
    );

    expect(await run(form)).toEqual({ message: "nothingSaved", values: typed });
    expect(flash()).toContain("nothingSaved");
    expect(log).toHaveBeenCalledOnce();
  });

  it("says that a rule deleted in the meantime no longer exists", async () => {
    const rule = createRule(db, storedRule());
    deleteRule(db, rule.id);

    expect(await updateRuleAction(rule.id, null, formOf(typed))).toEqual({
      message: "ruleGone",
      values: typed,
    });
    expect(flash()).toContain("ruleGone");
    expect(listRules(db)).toEqual([]);
  });
});
