import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createTranslator } from "next-intl";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DownloadForm } from "../../../src/app/backup/download-form";
import BackupPage from "../../../src/app/backup/page";
import { RestoreForm } from "../../../src/app/backup/restore-form";
import { ConfirmActionButton } from "../../../src/app/confirm-action-button";
import { FocusKeeper } from "../../../src/components/focus-keeper";
import { Notice } from "../../../src/components/notice";
import { loadMessages } from "../../../src/i18n/message-files";
import { block, flat, headings } from "../page-text";
import { renderPage } from "../render-page";

vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTimeZone: async () => "Europe/Paris",
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/backup/actions", () => ({
  restoreSnapshotAction: async () => null,
  deleteBeforeRestoreCopyAction: async () => undefined,
}));
vi.mock("../../../src/app/feedback/toast-provider", () => ({ useNotify: () => () => undefined }));

/** The words of each label, with the `name`, `type` and `autocomplete` of its control. */
function fields(html: string) {
  return [...html.matchAll(/<label for="([^"]+)" class="text-label[^>]*>(.*?)<\/label>/g)].map(
    (match) => {
      const input = html.match(/<input[^>]*>/g)!.find((tag) => tag.includes(`id="${match[1]}"`))!;
      const attribute = (name: string) => new RegExp(` ${name}="([^"]*)"`, "i").exec(input)?.[1];
      return [
        flat(match[2]!),
        attribute("name"),
        attribute("type"),
        attribute("autocomplete"),
      ].join(" | ");
    },
  );
}

describe("backup page", () => {
  const render = async () =>
    renderPage(await BackupPage(), [
      DownloadForm,
      RestoreForm,
      Notice,
      FocusKeeper,
      ConfirmActionButton,
    ]);
  let dataDir: string;
  let html: string;
  beforeAll(async () => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    vi.stubEnv("DEMAIN_SETUP_TOKEN", "");
    html = await render();
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("shows the copy made before the last restore, with its date on the server, when there is one", async () => {
    const file = path.join(dataDir, "before-restore.db");
    writeFileSync(file, "content");
    // Already the 12th in Paris.
    const madeAt = new Date("2026-12-11T23:30:00.000Z");
    utimesSync(file, madeAt, madeAt);

    const copy = block(await render(), "Copy made before the last restore");
    rmSync(file);

    expect(flat(copy)).toContain("Made on Dec 12, 2026.");
    expect(flat(copy)).toContain("Delete the copy");
  });

  it("has one h1, then the two downloads and the restore", () => {
    expect(headings(html, 1)).toEqual(["Backup and export"]);
    expect(headings(html, 2)).toEqual(["Encrypted snapshot", "JSON export", "Restore a snapshot"]);
  });

  it("puts each section in one card, never in another one", () => {
    expect(html.match(/<main/g)).toHaveLength(1);
    expect(html.match(/<section[^>]*data-card/g)).toHaveLength(3);
    expect(html.match(/bg-surface /g)).toHaveLength(3);
  });

  it("labels every field, with the names and autocomplete the server and browsers rely on", () => {
    expect(fields(block(html, "Encrypted snapshot"))).toEqual([
      "Password | password | password | new-password",
      "Repeat the password | passwordConfirmation | password | new-password",
    ]);
    expect(fields(block(html, "JSON export"))).toEqual([
      "Password (optional) | password | password | new-password",
      "Repeat the password (optional) | passwordConfirmation | password | new-password",
    ]);
    expect(fields(block(html, "Restore a snapshot"))).toEqual([
      "Snapshot file | snapshot | file | ",
      "Password of the snapshot | snapshotPassword | password | off",
      "Your current Demain password | password | password | current-password",
    ]);
  });

  it("keeps the words of the restore warning, opened by its state colour and icon", () => {
    const restore = block(html, "Restore a snapshot");

    expect(restore).toMatch(
      /<span class="[^"]*text-warning"><svg.*?<strong class="font-medium text-warning">Warning:<\/strong> Restoring replaces everything in Demain, your account and password included/,
    );
  });

  it("has one primary button, the encrypted snapshot", () => {
    const primary = [...html.matchAll(/<button[^>]*bg-primary[^>]*>(.*?)<\/button>/g)];

    expect(primary.map((match) => flat(match[1]!))).toEqual(["Download the snapshot"]);
  });
});
