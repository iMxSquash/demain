import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createCategoryAction,
  createQuietCategoryAction,
  updateCategoryAction,
} from "../../../src/app/categories/actions";
import { FLASH_COOKIE } from "../../../src/app/feedback/flash-codec";
import { createCategory, listCategories } from "../../../src/ledger/categories";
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

describe("the category form actions", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    holder.jar.clear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    db = openDatabase(dataDir);
    migrateDatabase(db);
    holder.db = db;
  });

  afterEach(() => {
    db.$client.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("creates a category with the colour chosen", async () => {
    const state = await createCategoryAction(
      null,
      formOf({ name: "Rent", icon: "house", color: "peach" }),
    );

    expect(state).toBeNull();
    expect(listCategories(db)).toEqual([expect.objectContaining({ name: "Rent", color: "peach" })]);
  });

  it("tells the creation in a toast from the categories page", async () => {
    await createCategoryAction(null, formOf({ name: "Rent", icon: "house" }));

    expect(holder.jar.has(FLASH_COOKIE)).toBe(true);
  });

  it("creates a category without a toast from the add-transaction flow", async () => {
    const state = await createQuietCategoryAction(null, formOf({ name: "Rent", icon: "house" }));

    expect(state).toBeNull();
    expect(listCategories(db)).toEqual([expect.objectContaining({ name: "Rent" })]);
    expect(holder.jar.has(FLASH_COOKIE)).toBe(false);
  });

  it("refuses a colour outside the set on its field, and sends back what was typed", async () => {
    const state = await createCategoryAction(null, formOf({ name: "Rent", color: "ultraviolet" }));

    expect(state).toEqual({
      field: "color",
      message: "categoryColorUnknown",
      name: "Rent",
      icon: "tag",
      color: "ultraviolet",
    });
    expect(listCategories(db)).toEqual([]);
  });

  it("sends back the chosen colour when the name is refused", async () => {
    const state = await createCategoryAction(null, formOf({ name: " ", color: "sky" }));

    expect(state).toMatchObject({ field: "name", color: "sky" });
  });

  it("changes the colour on edit, and keeps the stored one when none is posted", async () => {
    const category = createCategory(db, { name: "Rent", color: "peach" });

    await expect(
      updateCategoryAction(category.id, null, formOf({ name: "Housing" })),
    ).rejects.toThrow("redirect /categories");
    expect(listCategories(db)[0]).toMatchObject({ name: "Housing", color: "peach" });

    await expect(
      updateCategoryAction(category.id, null, formOf({ name: "Housing", color: "rose" })),
    ).rejects.toThrow("redirect /categories");
    expect(listCategories(db)[0]?.color).toBe("rose");
  });

  it("refuses an unknown colour on edit, the stored one staying", async () => {
    const category = createCategory(db, { name: "Rent", color: "peach" });

    const state = await updateCategoryAction(
      category.id,
      null,
      formOf({ name: "Rent", color: "ultraviolet" }),
    );

    expect(state).toMatchObject({ field: "color", color: "ultraviolet" });
    expect(listCategories(db)[0]?.color).toBe("peach");
  });
});
