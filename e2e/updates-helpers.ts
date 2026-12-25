import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";
import Database from "better-sqlite3";

export const { version: INSTALLED_VERSION } = JSON.parse(readFileSync("package.json", "utf8")) as {
  version: string;
};
export const CHECKED_AT = "2026-12-24T09:30:00.000Z";
export const UPDATE_COMMAND = "docker compose pull && docker compose up -d";

function withDatabase(action: (db: Database.Database) => void) {
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  try {
    action(db);
  } finally {
    db.close();
  }
}

export function setLastCheck(value: {
  checkedAt: string;
  outcome: "found" | "noRelease" | "unreachable" | "limitReached";
  latestVersion: string | null;
}) {
  withDatabase((db) => {
    db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run("update_check_last", JSON.stringify(value));
  });
}

export function clearUpdateSettings() {
  withDatabase((db) => {
    db.prepare(
      "DELETE FROM settings WHERE key IN ('update_check_last', 'update_check_daily')",
    ).run();
  });
}

export const updatesRegion = (page: Page) =>
  page.getByRole("main").getByRole("region", { name: "Updates", exact: true });
