import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readUpdaterStatus, requestUpdate } from "../../src/storage/update-files";
import { isAppHealthy, SystemdInstallation } from "../../updater/systemd";
import { installVersion } from "../../updater/install-version";
import { Updater } from "../../updater/updater";

// Each wait of the health check moves the clock, so that its deadline comes at once.
vi.mock("node:timers/promises", () => ({
  setTimeout: async (ms: number) => void vi.setSystemTime(Date.now() + ms),
}));

const COPY = "before-migration-2026-12-25T00-00-00-000Z.db";

describe("installation with systemd", () => {
  let root: string;
  let dataDir: string;
  let calls: string[];
  let tagged: string;
  let show: () => string;
  let healthy: boolean;
  /** What a version does to the data when systemd starts it. */
  let onStart: (version: string) => void;
  let failingStep: string | null;

  const release = (version: string) => path.join(root, "releases", version);
  const releases = () => readdirSync(path.join(root, "releases")).sort();
  const current = () => readlinkSync(path.join(root, "current"));
  const data = (name: string) => path.join(dataDir, name);
  const progress = () => readUpdaterStatus(dataDir)?.progress;

  const run = async (file: string, args: string[]) => {
    const command = [file, ...args].join(" ");
    calls.push(command);
    if (failingStep !== null && command.includes(failingStep)) throw new Error("refused");
    const folder = args.find((arg) => arg.startsWith("--working-directory="))?.split("=")[1];
    if (args.includes("clone")) {
      writeFileSync(path.join(folder!, "package.json"), JSON.stringify({ version: tagged }));
    }
    if (command === "systemctl restart demain.service") onStart(path.basename(current()));
    return args[0] === "show" ? show() : "";
  };
  const create = () => new SystemdInstallation({ root, run, isHealthy: async () => healthy });

  const options = () => ({
    dataDir,
    journalFile: path.join(root, "journal.json"),
    installation: create(),
    log: () => undefined,
  });

  async function update(version = "0.3.0") {
    const updater = new Updater(options());
    updater.signal();
    expect(requestUpdate(dataDir, version, new Date())).toBe("requested");
    await updater.runPendingRequest();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    root = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    dataDir = path.join(root, "data");
    mkdirSync(dataDir);
    writeFileSync(data("demain.db"), "old data");
    for (const version of ["0.1.0", "0.2.0"]) mkdirSync(release(version), { recursive: true });
    symlinkSync("releases/0.2.0", path.join(root, "current"));
    calls = [];
    tagged = "0.3.0";
    show = () => "NRestarts=0\nActiveState=active";
    healthy = true;
    onStart = () => undefined;
    failingStep = null;
  });
  afterEach(() => {
    vi.useRealTimers();
    rmSync(root, { recursive: true, force: true });
  });

  it("builds the version in its own folder, switches to it and keeps only the previous one", async () => {
    let linkDuringBuild = "";
    onStart = () => (linkDuringBuild = current());

    await update();

    expect(progress()).toMatchObject({ state: "succeeded", version: "0.3.0" });
    expect(linkDuringBuild).toBe("releases/0.3.0");
    expect(releases()).toEqual(["0.2.0", "0.3.0"]);
    const programs = calls.map((call) => /\/usr\/bin\/.*/.exec(call)?.[0] ?? call);
    expect(programs).toEqual([
      "systemctl stop demain-build.slice",
      `chown demain-build:demain-build ${release("0.3.0")}`,
      "/usr/bin/git clone --depth=1 --branch=v0.3.0 https://github.com/iMxSquash/demain .",
      "/usr/bin/npm ci --ignore-scripts --no-audit --no-fund",
      "/usr/bin/npm run build",
      "/usr/bin/npm prune --omit=dev --ignore-scripts --no-audit",
      `chown --recursive --no-dereference root:root ${release("0.3.0")}`,
      `chmod --recursive u=rwX,go=rX ${release("0.3.0")}`,
      "systemctl restart demain.service",
      "systemctl show --property=ActiveState,NRestarts demain.service",
    ]);
  });

  it("builds as another user, away from the data and the settings", async () => {
    await create().pull("", "0.3.0");

    const steps = calls.filter((call) => call.startsWith("systemd-run"));
    expect(steps).toHaveLength(4);
    for (const step of steps) {
      expect(step).toContain("--uid=demain-build --gid=demain-build");
      expect(step).toContain(`--property=ReadWritePaths=${release("0.3.0")} `);
      expect(step).toContain("--property=ProtectSystem=strict");
      expect(step).toContain(
        "InaccessiblePaths=-/var/lib/demain -/var/lib/demain-updater -/etc/demain",
      );
    }
  });

  it.each(["git clone", "npm ci", "npm run build", "chown --recursive"])(
    "leaves the running version and the data alone when `%s` fails",
    async (step) => {
      failingStep = step;

      await update();

      expect(progress()).toMatchObject({ state: "failed", reason: "download" });
      expect(current()).toBe("releases/0.2.0");
      expect(releases()).toEqual(["0.1.0", "0.2.0"]);
      expect(readFileSync(data("demain.db"), "utf8")).toBe("old data");
      expect(calls.some((call) => /systemctl (restart|stop) demain\.service/.test(call))).toBe(
        false,
      );
    },
  );

  it("refuses a tag that holds another version", async () => {
    tagged = "0.1.0";

    await update();

    expect(progress()).toMatchObject({ state: "failed", reason: "download" });
    expect(existsSync(release("0.3.0"))).toBe(false);
  });

  it("puts the previous version back when the app is never healthy", async () => {
    onStart = (version) => (healthy = version === "0.2.0");

    await update();

    expect(progress()).toMatchObject({ state: "failed", reason: "start" });
    expect(current()).toBe("releases/0.2.0");
    expect(releases()).toEqual(["0.2.0"]);
    expect(readFileSync(data("demain.db"), "utf8")).toBe("old data");
    expect(existsSync(data("failed-update.db"))).toBe(false);
  });

  it("puts the link and the database back when a migration fails", async () => {
    onStart = (version) => {
      const isNew = version === "0.3.0";
      show = () => `NRestarts=0\nActiveState=${isNew ? "failed" : "active"}`;
      healthy = !isNew;
      if (!isNew) return;
      writeFileSync(data(COPY), "old data");
      writeFileSync(data("demain.db"), "half migrated");
    };

    await update();

    expect(progress()).toMatchObject({ state: "failed", reason: "start" });
    expect(current()).toBe("releases/0.2.0");
    expect(readFileSync(data("demain.db"), "utf8")).toBe("old data");
    expect(readFileSync(data("failed-update.db"), "utf8")).toBe("half migrated");
  });

  it("does not count the restarts of the version before", async () => {
    show = () => "NRestarts=7\nActiveState=active";

    await update();

    expect(progress()).toMatchObject({ state: "succeeded" });
  });

  it("gives up on an app that restarts in a loop", async () => {
    let restarts = 0;
    onStart = (version) => {
      healthy = version === "0.2.0";
      show = () => `NRestarts=${healthy ? 0 : restarts++}\nActiveState=activating`;
    };

    await update();

    expect(restarts).toBe(4);
    expect(progress()).toMatchObject({ state: "failed", reason: "start" });
  });

  it("deletes the new release when the update stops before the switch", async () => {
    mkdirSync(path.join(root, "journal.json.partial"));

    await update();

    expect(progress()).toMatchObject({ state: "failed", reason: "download" });
    expect(current()).toBe("releases/0.2.0");
    expect(existsSync(release("0.3.0"))).toBe(false);
  });

  it("finishes the rollback of an updater that was stopped", async () => {
    mkdirSync(release("0.3.0"));
    unlinkSync(path.join(root, "current"));
    symlinkSync("releases/0.3.0", path.join(root, "current"));
    writeFileSync(data(COPY), "old data");
    writeFileSync(data("demain.db"), "migrated");
    const journal = {
      phase: "rollingBack",
      version: "0.3.0",
      repository: path.join(root, "releases"),
      previousImage: "0.2.0",
      newImage: "0.3.0",
      copiesBefore: [],
    };
    writeFileSync(path.join(root, "journal.json"), JSON.stringify(journal));

    await new Updater(options()).recover();

    expect(progress()).toMatchObject({ state: "failed", reason: "start" });
    expect(current()).toBe("releases/0.2.0");
    expect(existsSync(release("0.3.0"))).toBe(false);
    expect(readFileSync(data("demain.db"), "utf8")).toBe("old data");
  });

  describe("by hand", () => {
    it("installs the first version", async () => {
      rmSync(path.join(root, "current"));

      expect(await installVersion(options(), "0.3.0")).toBe(true);
      expect(current()).toBe("releases/0.3.0");
    });

    it("only restarts the version already there", async () => {
      expect(await installVersion(options(), "0.2.0")).toBe(true);
      expect(calls[0]).toBe("systemctl restart demain.service");
      expect(releases()).toEqual(["0.1.0", "0.2.0"]);
    });

    it("updates, and says when the version was refused or put back", async () => {
      expect(await installVersion(options(), "0.3.0")).toBe(true);
      expect(await installVersion(options(), "0.2.0")).toBe(false);
      tagged = "0.4.0";
      onStart = (version) => (healthy = version !== "0.4.0");
      expect(await installVersion(options(), "0.4.0")).toBe(false);
      expect(current()).toBe("releases/0.3.0");
    });
  });

  it("says that the rollback failed when the previous version does not start either", async () => {
    onStart = () => (show = () => "NRestarts=0\nActiveState=failed");

    await update();

    expect(progress()).toMatchObject({ state: "failed", reason: "rollback" });
    expect(current()).toBe("releases/0.2.0");
  });

  it.each(["0.2.0", "0.1.0", "0.2.0-rc.1"])(
    "refuses %s, which is not newer than the installed 0.2.0",
    async (version) => {
      await update(version);

      expect(progress()).toMatchObject({ state: "failed", version, reason: "setup" });
      expect(calls).toEqual([]);
    },
  );

  it.each([null, "releases", "/etc", "releases/latest", "elsewhere/0.2.0"])(
    "refuses to update when current leads to %s",
    async (target) => {
      unlinkSync(path.join(root, "current"));
      if (target !== null) symlinkSync(target, path.join(root, "current"));

      expect(create().installedVersion()).toBeNull();
      await expect(create().check("0.3.0")).rejects.toThrow(/current/);
    },
  );
});

describe("health check without Docker", () => {
  let server: Server;
  let status: number;
  const port = () => String((server.address() as AddressInfo).port);

  beforeEach(async () => {
    server = createServer(({ url }, response) => {
      const isElsewhere = url !== "/health";
      response.writeHead(isElsewhere ? 200 : status, { Location: "/elsewhere" }).end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  });
  afterEach(() => void server.close());

  it.each([
    [200, true],
    [503, false],
    [302, false],
  ])("answers for the status %i: %s", async (answer, expected) => {
    status = answer;
    expect(await isAppHealthy(port())).toBe(expected);
  });

  it("is false when nothing listens", async () => {
    const closed = port();
    await new Promise((resolve) => server.close(resolve));
    expect(await isAppHealthy(closed)).toBe(false);
  });
});

describe("files of deploy/systemd", () => {
  const read = (name: string) => readFileSync(path.join("deploy/systemd", name), "utf8");

  it("runs the app as a user that cannot write to its code", () => {
    const unit = read("demain.service");
    expect(unit).toMatch(/^User=demain$/m);
    expect(unit).toMatch(/^ProtectSystem=strict$/m);
    expect(unit).not.toMatch(/^ReadWritePaths=/m);
    expect(unit).toContain("DEMAIN_INSTALL=systemd");
  });

  it("does not turn the update service on by itself", () => {
    expect(read("install.sh")).not.toMatch(/enable.*updater/);
    expect(spawnSync("bash", ["-n", "deploy/systemd/install.sh"]).status).toBe(0);
  });
});
