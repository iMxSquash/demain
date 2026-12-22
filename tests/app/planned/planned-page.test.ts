import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfirmActionButton } from "../../../src/app/confirm-action-button";
import EditPlannedItemPage from "../../../src/app/planned/[id]/edit/page";
import PlannedPage from "../../../src/app/planned/page";
import { PlannedItemDetailsForm } from "../../../src/app/planned/planned-item-details-form";
import { PlannedItemEndDateForm } from "../../../src/app/planned/planned-item-end-date-form";
import { PlannedItemForm } from "../../../src/app/planned/planned-item-form";
import { PlannedItemVersionForm } from "../../../src/app/planned/planned-item-version-form";
import { loadMessages } from "../../../src/i18n/message-files";
import { createAccount } from "../../../src/ledger/accounts";
import {
  addPlannedItemVersion,
  cancelPlannedItem,
  createPlannedItem,
} from "../../../src/ledger/planned-items";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";
import { renderPage } from "../render-page";

vi.mock("next/cache", () => ({
  cacheTag: () => undefined,
  cacheLife: () => undefined,
  updateTag: () => undefined,
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
// The table head is a server component that calls the hook: here it runs outside a React render.
vi.mock("next-intl", async (importOriginal) => {
  const original = await importOriginal<typeof import("next-intl")>();
  return {
    ...original,
    useTranslations: (namespace: string) =>
      original.createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
  };
});
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));

const CLIENT = [
  ConfirmActionButton,
  PlannedItemDetailsForm,
  PlannedItemEndDateForm,
  PlannedItemForm,
  PlannedItemVersionForm,
];
const TODAY = "2026-12-22";

describe("the planned item pages", () => {
  let dataDir: string;
  let ids: { rent: number; cancelled: number };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    const db = openDatabase(dataDir);
    migrateDatabase(db);
    const account = (name: string, kind: "checking" | "savings") =>
      createAccount(db, {
        name,
        kind,
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 0,
      }).id;
    const current = account("Current", "checking");
    const savings = account("Savings A", "savings");
    const monthly = {
      accountId: current,
      startDate: "2026-10-05",
      repetition: { kind: "monthly_on_day", day: 5 },
    } as const;
    const rent = createPlannedItem(db, {
      ...monthly,
      name: "Rent",
      kind: "expense",
      amount: -65_000,
    }).id;
    createPlannedItem(db, { ...monthly, name: "Salary", kind: "income", amount: 245_000 });
    createPlannedItem(db, {
      ...monthly,
      name: "Saving up",
      kind: "transfer",
      destinationAccountId: savings,
      amount: -30_000,
    });
    addPlannedItemVersion(db, rent, {
      effectiveFrom: "2027-02-05",
      repetition: { kind: "monthly_on_day", day: 5 },
      amount: -70_000,
    });
    const cancelled = createPlannedItem(db, {
      ...monthly,
      name: "Old gym",
      kind: "expense",
      amount: -2_000,
    }).id;
    cancelPlannedItem(db, cancelled);
    db.$client.close();
    ids = { rent, cancelled };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const renderList = async () => renderPage(await PlannedPage(), CLIENT);
  const renderEdit = async (id: number) =>
    renderPage(await EditPlannedItemPage({ params: Promise.resolve({ id: String(id) }) }), CLIENT);

  const amounts = (html: string) =>
    [...html.matchAll(/<span data-amount=""[^>]*>([^<]*)<\/span>/g)].map((match) => match[1]);
  /** The markup of each body row, in order. */
  const rows = (html: string) =>
    [...html.matchAll(/<tr[^>]*>(?:(?!<\/tr>).)*<\/tr>/gs)]
      .map((match) => match[0])
      .filter((row) => row.includes('scope="row"'));
  /** The label of each control that has a name, read through the `for` of the label. */
  const labels = (html: string) => {
    const names = new Map<string, string>();
    for (const [tag] of html.matchAll(/<(?:input|select|textarea)[^>]*>/g)) {
      const id = / id="([^"]+)"/.exec(tag)?.[1];
      const name = / name="([^"]+)"/.exec(tag)?.[1];
      if (id !== undefined && name !== undefined) names.set(id, name);
    }
    const labelled = [...html.matchAll(/<label[^>]*for="([^"]+)"[^>]*>([^<]*)/g)];
    return Object.fromEntries(labelled.map(([, id, text]) => [names.get(id!) ?? id, text]));
  };

  it("keeps one h1, one frame, no inline style and the ids that links point at", async () => {
    const pages = [
      { title: "Planned items", html: await renderList(), ids: ["list-heading", "new-heading"] },
      {
        title: "Edit Rent",
        html: await renderEdit(ids.rent),
        ids: ["summary-heading", "versions-heading"],
      },
    ];

    for (const { title, html, ids: headings } of pages) {
      expect([...html.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((match) => match[1])).toEqual([
        title,
      ]);
      expect(html.match(/<main/g)).toHaveLength(1);
      expect(html).not.toContain("style=");
      for (const id of headings) expect(html).toMatch(new RegExp(`<h2[^>]*id="${id}"`));
      // Every section is a card of the inner page template.
      expect(html.match(/<section[^>]*data-card=""/g)).toHaveLength(
        html.match(/<section/g)!.length,
      );
    }
    expect(pages[1]!.html).toMatch(/<a[^>]*href="\/planned"[^>]*>.*?Back to planned items<\/a>/);
  });

  it("lists one row per item in a captioned table, without the cancelled one", async () => {
    const html = await renderList();

    expect(html).toContain("Planned items with their schedule and amount</caption>");
    expect(rows(html).map((row) => /<th[^>]*>([^<]*)/.exec(row)?.[1])).toEqual([
      "Rent",
      "Salary",
      "Saving up",
    ]);
    expect(rows(html)[0]!.replace(/<[^>]*>/g, "|")).toMatch(/Edit\|* Rent/);
  });

  it("wraps every amount in Amount, uncoloured, the sign alone carrying the direction", async () => {
    const list = await renderList();
    const edit = await renderEdit(ids.rent);

    // A transfer has no direction of its own: no sign.
    expect(rows(list).map(amounts)).toEqual([["−€650.00"], ["+€2,450.00"], ["€300.00"]]);
    expect(rows(edit).map(amounts)).toEqual([["−€650.00"], ["−€700.00"]]);
    for (const html of [list, edit]) {
      expect(html.replace(/<span data-amount=""[^>]*>[^<]*<\/span>/g, "")).not.toContain("€");
      expect(html).not.toContain("text-positive");
    }
  });

  it("tells the status of a version and of a cancelled item in a pill", async () => {
    const edit = await renderEdit(ids.rent);
    const [inEffect, upcoming] = rows(edit);
    expect(inEffect).toMatch(/<span class="[^"]*rounded-pill[^"]* text-text"[^>]*>In effect</);
    expect(upcoming).toMatch(/<span class="[^"]*rounded-pill[^"]* text-text"[^>]*>Upcoming</);

    const cancelled = await renderEdit(ids.cancelled);
    expect(cancelled).toMatch(
      /<span class="[^"]*rounded-pill[^"]* text-text-muted"[^>]*>Cancelled</,
    );
    expect(cancelled).not.toContain('id="version-form-heading"');
  });

  it("offers no repetition and no end date for a one-off item, and posts it as one", async () => {
    const db = openDatabase(dataDir);
    const oneOff = createPlannedItem(db, {
      accountId: 1,
      name: "Boiler check",
      kind: "expense",
      startDate: "2027-03-01",
      repetition: null,
      amount: -9_500,
    }).id;
    db.$client.close();
    const html = await renderEdit(oneOff);

    expect(html).toContain('<input type="hidden" name="repetition" value="once"/>');
    expect(labels(html)).not.toHaveProperty("repetition");
    expect(labels(html)).toHaveProperty("businessDayRule");
    expect(html).not.toContain('id="end-date-heading"');
  });

  it("labels every field of the new item form", async () => {
    const html = await renderList();

    expect(labels(html)).toMatchObject({
      name: "Name",
      accountId: "Account",
      destinationAccountId: "Destination account",
      categoryId: "Category",
      startDate: "First date",
      repetition: "Repeats",
      repetitionValue: "Day of the month",
      endDate: "End date",
      businessDayRule: "If the date falls on a weekend",
      amount: "Amount",
      provisionLabelFilter: "Label filter",
      matchWindowDays: "Window, in days",
      matchTolerancePercent: "Tolerance, in percent",
    });
    for (const legend of ["Type", "Amount mode", "Occurrences averaged"])
      expect(html).toMatch(new RegExp(`<legend[^>]*>${legend}</legend>`));
  });

  it("gives its fields no fixed id: the page left behind stays in the document with its own", async () => {
    const fieldIds = (html: string) =>
      [...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((match) => match[1]);
    const edit = fieldIds(await renderEdit(ids.rent));

    expect(new Set(edit).size).toBe(edit.length);
    expect(edit).not.toContain("name");
    expect(fieldIds(await renderList())).not.toContain("name");
  });
});
