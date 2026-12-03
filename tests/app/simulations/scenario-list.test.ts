import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  loadScenarioRows,
  orderScenarios,
  type ScenarioRow,
} from "../../../src/app/simulations/data";
import { createAccount } from "../../../src/ledger/accounts";
import { createPlannedItem } from "../../../src/ledger/planned-items";
import { addModification, createScenario } from "../../../src/ledger/scenarios";
import { migrateDatabase, openDatabase } from "../../../src/storage/database";

function row(id: number, status: ScenarioRow["status"], createdAt: string): ScenarioRow {
  return {
    id,
    name: `Scenario ${id}`,
    status,
    validatedAt: status === "validated" ? createdAt : null,
    createdAt,
    modificationCount: 0,
    plannedItemCount: 0,
  };
}

describe("the scenario list", () => {
  it("shows the drafts newest first, then the validated scenarios newest first", () => {
    const rows = [
      row(1, "validated", "2026-10-01"),
      row(2, "draft", "2026-10-05"),
      row(3, "validated", "2026-11-01"),
      row(4, "draft", "2026-11-20"),
      row(5, "draft", "2026-10-05"),
    ];

    expect(orderScenarios(rows).map(({ id }) => id)).toEqual([4, 5, 2, 3, 1]);
  });

  it("counts the children of a life event and the planned items a scenario created", () => {
    const dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    const db = openDatabase(dataDir);
    try {
      migrateDatabase(db);
      const accountId = createAccount(db, {
        name: "Checking",
        kind: "checking",
        currency: "EUR",
        openingDate: "2026-01-01",
        openingBalance: 100_000,
      }).id;
      const { id } = createScenario(db, "Move out", "2026-11-01");
      const lifeEvent = addModification(db, id, {
        type: "life_event",
        label: "Move",
        parameters: {},
      });
      addModification(db, id, {
        type: "one_off_purchase",
        label: "Sofa",
        parameters: { accountId, date: "2027-01-10", amount: 50_000, categoryId: null },
        parentId: lifeEvent.id,
      });
      createPlannedItem(
        db,
        {
          name: "Rent",
          kind: "expense",
          accountId,
          startDate: "2027-01-05",
          repetition: { kind: "monthly_on_day", day: 5 },
          amount: -80_000,
        },
        { sourceScenarioId: id },
      );

      expect(loadScenarioRows(db)).toMatchObject([
        { id, modificationCount: 2, plannedItemCount: 1 },
      ]);
    } finally {
      db.$client.close();
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it.each([
    ["en", en],
    ["fr", fr],
  ] as const)("every key exists in English and in French: %s", (locale, messages) => {
    const t = createTranslator({
      locale,
      messages,
      namespace: "simulations",
      onError: (error) => {
        throw error;
      },
    });

    const feedback = createTranslator({
      locale,
      messages,
      namespace: "feedback",
      onError: (error) => {
        throw error;
      },
    });
    const texts = [
      feedback("scenarioRenamed"),
      feedback("scenarioDuplicated", { name: "Buy a car (copy)" }),
      feedback("scenarioDeleted"),
      t("metaTitle"),
      t("caption"),
      t("columns.name"),
      t("columns.status"),
      t("columns.modifications"),
      t("columns.actions"),
      t("renameField"),
      t("rename"),
      t("delete"),
      t("title"),
      t("settingsLink"),
      t("newName"),
      t("newHint"),
      t("create"),
      t("reference"),
      t("status.reference"),
      t("status.draft"),
      t("status.validated", { date: "12 Nov 2026" }),
      t("modificationSummary", { count: 3 }),
      t("referenceSummary"),
      t("empty"),
      t("copyName", { name: "Buy a car" }),
      t("keepIt"),
      t("renameLabel", { name: "Buy a car" }),
      t("duplicateLabel", { name: "Buy a car" }),
      t("deleteLabel", { name: "Buy a car" }),
      t("deleteTitle", { name: "Buy a car" }),
      t("deleteDraft", { count: 3 }),
      t("deleteValidated", { count: 4, planned: 3 }),
    ];

    expect(texts.every((text) => text.length > 0)).toBe(true);
    expect(texts.join(" ")).not.toMatch(/[{}]/);
  });

  it("says the delete sentences of the design in English", () => {
    const t = createTranslator({ locale: "en", messages: en, namespace: "simulations" });

    expect(t("deleteDraft", { count: 3 })).toBe(
      "The scenario and its 3 modifications are deleted. Nothing real changes.",
    );
    expect(t("deleteValidated", { count: 4, planned: 3 })).toBe(
      "The scenario and its 4 modifications are deleted. The 3 planned items it created stay, without a link to the scenario.",
    );
  });
});
