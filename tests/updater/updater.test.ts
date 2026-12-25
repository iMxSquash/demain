import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readUpdaterStatus, requestUpdate } from "../../src/storage/update-files";
import { Updater, type UpdaterOptions } from "../../updater/updater";

const OLD_COPY = "before-migration-2026-12-01T00-00-00-000Z.db";
const NEW_COPY = "before-migration-2026-12-25T00-00-00-000Z.db";

describe("updater", () => {
  let root: string;
  let dataDir: string;
  let started: string[];
  let stateAtStart: unknown[];
  let installation: { [K in keyof UpdaterOptions["installation"]]: ReturnType<typeof vi.fn> };

  const file = (name: string) => path.join(dataDir, name);
  const read = (name: string) => readFileSync(file(name), "utf8");
  const progress = () => readUpdaterStatus(dataDir)?.progress;
  const journalFile = () => path.join(root, "journal.json");
  const createUpdater = () =>
    new Updater({
      dataDir,
      journalFile: journalFile(),
      installation: installation as unknown as UpdaterOptions["installation"],
      log: () => undefined,
    });

  /** What the new version does to the data directory when Docker starts it. */
  function onStart(newVersion: () => void) {
    installation.start.mockImplementation(async (_repository: string, image: string) => {
      stateAtStart.push(progress()?.state);
      started.push(`${image} on ${read("demain.db")}`);
      if (image === "new") newVersion();
    });
  }

  async function update(version = "0.2.0") {
    const updater = createUpdater();
    updater.signal();
    expect(requestUpdate(dataDir, version, new Date())).toBe("requested");
    await updater.runPendingRequest();
  }

  const migrateThenFail = () => {
    writeFileSync(file(NEW_COPY), "old data");
    writeFileSync(file("demain.db"), "migrated data");
    writeFileSync(file("demain.db-wal"), "migrated log");
    writeFileSync(file("demain.db-shm"), "index");
    throw new Error("unhealthy");
  };

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    dataDir = path.join(root, "data");
    mkdirSync(dataDir);
    writeFileSync(file("demain.db"), "old data");
    writeFileSync(file(OLD_COPY), "older data");
    started = [];
    stateAtStart = [];
    installation = {
      check: vi.fn(async () => ({ repository: "registry/demain", previousImage: "old" })),
      pull: vi.fn(async () => "new"),
      keepPrevious: vi.fn(async () => undefined),
      removeTag: vi.fn(async () => undefined),
      start: vi.fn(),
      stop: vi.fn(async () => undefined),
    };
    onStart(() => undefined);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("does nothing without a request", async () => {
    await createUpdater().runPendingRequest();

    expect(installation.check).not.toHaveBeenCalled();
  });

  it("installs the version asked for and says so", async () => {
    await update();

    expect(installation.pull).toHaveBeenCalledWith("registry/demain", "0.2.0");
    expect(started).toEqual(["new on old data"]);
    expect(stateAtStart).toEqual(["restarting"]);
    expect(progress()).toMatchObject({ state: "succeeded", version: "0.2.0" });
    expect(installation.removeTag).toHaveBeenCalledWith("registry/demain", "0.2.0");
    expect(existsSync(journalFile())).toBe(false);
    expect(existsSync(file("update-request.json"))).toBe(false);
  });

  it.each([
    ["setup", "check"],
    ["download", "pull"],
  ] as const)("reports %s and leaves the app running", async (reason, step) => {
    installation[step].mockRejectedValue(new Error("refused"));

    await update();

    expect(progress()).toMatchObject({ state: "failed", version: "0.2.0", reason });
    expect(installation.start).not.toHaveBeenCalled();
    expect(installation.stop).not.toHaveBeenCalled();
    expect(read("demain.db")).toBe("old data");
  });

  it("puts back the previous image and the copy made before the migrations", async () => {
    onStart(migrateThenFail);

    await update();

    expect(installation.stop).toHaveBeenCalledOnce();
    expect(started).toEqual(["new on old data", "old on old data"]);
    expect(stateAtStart).toEqual(["restarting", "rollingBack"]);
    expect(existsSync(file("demain.db-wal"))).toBe(false);
    expect(existsSync(file("demain.db-shm"))).toBe(false);
    // What the failed version wrote is put aside, its write-ahead log included.
    expect(read("failed-update.db")).toBe("migrated data");
    expect(read("failed-update.db-wal")).toBe("migrated log");
    expect(read(NEW_COPY)).toBe("old data");
    expect(progress()).toMatchObject({ state: "failed", reason: "start" });
  });

  it("keeps the database when no migration was applied", async () => {
    writeFileSync(file("demain.db-wal"), "last changes");
    onStart(() => {
      throw new Error("unhealthy");
    });

    await update();

    expect(started).toEqual(["new on old data", "old on old data"]);
    expect(read("demain.db-wal")).toBe("last changes");
    expect(existsSync(file("failed-update.db"))).toBe(false);
  });

  it("replaces no data while the app cannot be stopped", async () => {
    onStart(migrateThenFail);
    installation.stop.mockRejectedValue(new Error("no answer"));

    await update();

    expect(read("demain.db")).toBe("migrated data");
    expect(progress()).toMatchObject({ state: "failed", reason: "rollback" });
  });

  it("is not blocked by folders and broken links the app left", async () => {
    const folder = (name: string) =>
      mkdirSync(path.join(file(name), "inside"), { recursive: true });
    folder("failed-update.db");
    onStart(() => {
      writeFileSync(file(NEW_COPY), "old data");
      writeFileSync(file("demain.db"), "migrated data");
      for (const name of ["failed-update.db", "demain.db-shm", "demain.db.partial"]) folder(name);
      symlinkSync(path.join(root, "missing"), file("demain.db-wal"));
      throw new Error("unhealthy");
    });

    await update();

    expect(started).toEqual(["new on old data", "old on old data"]);
    expect(readdirSync(dataDir).filter((name) => name.startsWith("demain.db"))).toEqual([
      "demain.db",
    ]);
    expect(read("failed-update.db")).toBe("migrated data");
  });

  it("does not take a link for a copy", async () => {
    onStart(() => {
      writeFileSync(path.join(root, "secret"), "outside");
      symlinkSync(path.join(root, "secret"), file(NEW_COPY));
      throw new Error("unhealthy");
    });

    await update();

    expect(read("demain.db")).toBe("old data");
    expect(progress()).toMatchObject({ state: "failed", reason: "rollback" });
  });

  describe("restarted in the middle", () => {
    const journal = (phase: string) =>
      writeFileSync(
        journalFile(),
        JSON.stringify({
          phase,
          version: "0.2.0",
          repository: "registry/demain",
          previousImage: "old",
          newImage: "new",
          copiesBefore: [OLD_COPY],
        }),
      );

    it("finishes the update", async () => {
      journal("restarting");

      await createUpdater().recover();

      expect(started).toEqual(["new on old data"]);
      expect(progress()).toMatchObject({ state: "succeeded" });
    });

    it("finishes the rollback, without trying the new version again", async () => {
      journal("rollingBack");
      writeFileSync(file(NEW_COPY), "old data");
      writeFileSync(file("demain.db"), "migrated data");

      await createUpdater().recover();

      expect(started).toEqual(["old on old data"]);
      expect(progress()).toMatchObject({ state: "failed", reason: "start" });
    });

    it.each([
      ["before the database moved", "migrated data", null],
      ["before the copy took its place", null, "migrated data"],
      ["once the copy was in place", "old data", "migrated data"],
    ])("keeps the failed database when stopped %s", async (_, database, aside) => {
      journal("rollingBack");
      writeFileSync(file(NEW_COPY), "old data");
      writeFileSync(file("failed-update.db-wal"), "migrated log");
      rmSync(file("demain.db"));
      if (database !== null) writeFileSync(file("demain.db"), database);
      if (aside !== null) writeFileSync(file("failed-update.db"), aside);

      await createUpdater().recover();

      expect(started).toEqual(["old on old data"]);
      expect(read("failed-update.db")).toBe("migrated data");
      expect(read("failed-update.db-wal")).toBe("migrated log");
    });

    it("does not replace again a database already put back", async () => {
      journal("restored");
      writeFileSync(file(NEW_COPY), "old data");
      writeFileSync(file("demain.db"), "typed since");

      await createUpdater().recover();

      expect(started).toEqual(["old on typed since"]);
      expect(installation.stop).not.toHaveBeenCalled();
    });

    it.each([
      ["downloading", "download"],
      ["restarting", "interrupted"],
    ])("reports an update stopped while %s without a journal", async (state, reason) => {
      writeFileSync(
        file("update-status.json"),
        JSON.stringify({ seenAt: new Date(), state, version: "0.2.0" }),
      );

      await createUpdater().recover();

      expect(progress()).toMatchObject({ state: "failed", version: "0.2.0", reason });
      expect(installation.start).not.toHaveBeenCalled();
    });

    it("keeps the last result on show", async () => {
      await update();

      await createUpdater().recover();

      expect(progress()).toMatchObject({ state: "succeeded", version: "0.2.0" });
    });
  });
});
