import {
  lchownSync,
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

import type { UpdateProgress } from "../../src/domain/update-protocol";
import {
  giveToOwner,
  isUpdateRunning,
  readPendingRequest,
  readUpdaterStatus,
  readUpdaterView,
  removeRequest,
  requestUpdate,
  writeUpdaterStatus,
} from "../../src/storage/update-files";

vi.mock("node:fs", async (original) => ({
  ...(await original<typeof import("node:fs")>()),
  lchownSync: vi.fn(),
}));

const NOW = new Date("2026-12-25T12:00:00.000Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

describe("update files", () => {
  let dataDir: string;
  const file = (name: string) => path.join(dataDir, name);
  const signal = (progress: UpdateProgress, seenAt = NOW) =>
    writeUpdaterStatus(dataDir, { seenAt, progress });

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("asks nothing without an updater, or when it stopped signalling itself", () => {
    expect(requestUpdate(dataDir, "0.2.0", NOW)).toBe("noUpdater");
    signal({ state: "idle" });
    expect(requestUpdate(dataDir, "0.2.0", later(61))).toBe("noUpdater");

    expect(existsSync(file("update-request.json"))).toBe(false);
  });

  it("writes the request the updater reads, then takes away", () => {
    signal({ state: "idle" });

    expect(requestUpdate(dataDir, "0.2.0", NOW)).toBe("requested");

    expect(readUpdaterView(dataDir, NOW)).toEqual({ state: "waiting", version: "0.2.0" });
    expect(readPendingRequest(dataDir, NOW)).toEqual({ version: "0.2.0", requestedAt: NOW });
    removeRequest(dataDir);
    expect(readUpdaterView(dataDir, NOW)).toEqual({ state: "idle" });
    expect(readdirSync(dataDir)).toEqual(["update-status.json"]);
  });

  it("refuses a second request while one waits, and replaces one left by a crash", () => {
    signal({ state: "idle" });
    requestUpdate(dataDir, "0.2.0", NOW);

    expect(requestUpdate(dataDir, "0.3.0", later(30))).toBe("running");
    expect(readPendingRequest(dataDir, NOW)?.version).toBe("0.2.0");

    signal({ state: "idle" }, later(121));
    expect(requestUpdate(dataDir, "0.3.0", later(121))).toBe("requested");
    expect(readPendingRequest(dataDir, later(121))?.version).toBe("0.3.0");
  });

  it.each(["downloading", "restarting", "rollingBack"] as const)(
    "refuses a request while the updater is %s",
    (state) => {
      signal({ state, version: "0.2.0" });

      expect(isUpdateRunning(readUpdaterView(dataDir, NOW)!)).toBe(true);
      expect(requestUpdate(dataDir, "0.2.0", NOW)).toBe("running");
    },
  );

  it("accepts a new request after a failure", () => {
    signal({ state: "failed", version: "0.2.0", finishedAt: NOW, reason: "download" });

    expect(requestUpdate(dataDir, "0.2.0", NOW)).toBe("requested");
  });

  it("follows no link, and reads neither a folder nor a large file", () => {
    const valid = JSON.stringify({ version: "0.2.0", requestedAt: NOW });
    writeFileSync(file("elsewhere"), valid);
    symlinkSync(file("elsewhere"), file("update-request.json"));
    expect(readPendingRequest(dataDir, NOW)).toBeNull();
    removeRequest(dataDir);
    expect(readFileSync(file("elsewhere"), "utf8")).toBe(valid);

    mkdirSync(file("update-request.json"));
    expect(readPendingRequest(dataDir, NOW)).toBeNull();
    removeRequest(dataDir);

    writeFileSync(file("update-request.json"), valid.padEnd(2000));
    expect(readPendingRequest(dataDir, NOW)).toBeNull();
  });

  it("replaces a link put in place of a file it writes, without writing through it", () => {
    writeFileSync(file("elsewhere"), "untouched");
    symlinkSync(file("elsewhere"), file("update-status.json"));
    symlinkSync(file("elsewhere"), file("update-status.json.partial"));

    signal({ state: "idle" });

    expect(readFileSync(file("elsewhere"), "utf8")).toBe("untouched");
    expect(readUpdaterStatus(dataDir)?.progress).toEqual({ state: "idle" });
  });

  it("gives what root writes to the user of the app", () => {
    const getuid = vi.spyOn(process, "getuid");
    getuid.mockReturnValue(1000);
    giveToOwner(file("any"), dataDir);
    expect(lchownSync).not.toHaveBeenCalled();

    getuid.mockReturnValue(0);
    giveToOwner(file("any"), dataDir);
    expect(lchownSync).toHaveBeenCalledWith(file("any"), expect.any(Number), expect.any(Number));
  });
});
