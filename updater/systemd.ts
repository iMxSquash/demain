import {
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import path from "node:path";

import { isNewerVersion, isVersion } from "../src/domain/app-version.ts";
import { DEFAULT_SOURCE_URL } from "../src/storage/source-url.ts";
import { runCommand } from "./run-command.ts";
import { type Installation, JOURNAL_FILE, type UpdaterOptions } from "./updater.ts";
import { MAX_RESTARTS, waitUntilHealthy } from "./wait-until-healthy.ts";

// Paths and names shared with the files of deploy/systemd/.
const ROOT = "/opt/demain";
const DATA_DIR = "/var/lib/demain";
const SERVICE = "demain.service";
const BUILD_USER = "demain-build";
const BUILD_SLICE = "demain-build.slice";

const BUILD_STEP_LIMIT_MS = 30 * 60_000;
const HEALTH_TIMEOUT_MS = 3 * 60_000;
const HEALTH_REQUEST_TIMEOUT_MS = 5_000;

export interface SystemdSetup {
  root: string;
  run: typeof runCommand;
  isHealthy: () => Promise<boolean>;
}

/**
 * Everything the updater does to an installation without Docker (ADR-030): `releases/<version>/`
 * folders and a `current` link to the active one. The Docker updater names a version by a repository
 * and an image: here the repository is the folder of the releases, and the image is a version.
 */
export class SystemdInstallation implements Installation {
  private readonly releases: string;
  private readonly current: string;
  private readonly setup: SystemdSetup;

  constructor(setup: SystemdSetup) {
    this.setup = setup;
    this.releases = path.join(setup.root, "releases");
    this.current = path.join(setup.root, "current");
  }

  /** Null when `current` does not lead to a release. */
  installedVersion(): string | null {
    let target: string;
    try {
      target = readlinkSync(this.current);
    } catch {
      return null;
    }
    const version = path.basename(target);
    const isRelease = path.resolve(this.setup.root, target) === this.release(version);
    return isRelease && isVersion(version) ? version : null;
  }

  /** Throws when this updater cannot update the installation. Changes nothing. */
  async check(version: string): Promise<{ repository: string; previousImage: string }> {
    const installed = this.installedVersion();
    if (installed === null) throw new Error(`${this.current} is not a link to a release`);
    // An older version could bring back a fixed vulnerability.
    if (!isNewerVersion(version, installed)) {
      throw new Error(`Version ${version} is not newer than ${installed}`);
    }
    return { repository: this.releases, previousImage: installed };
  }

  /**
   * Fetches and builds a version in its own folder. The one that runs is not touched. After a
   * failure, `removeTag` deletes what is left.
   */
  async pull(_releases: string, version: string): Promise<string> {
    const { run } = this.setup;
    const release = this.release(version);
    await this.discard(version);
    mkdirSync(release);
    await run("chown", [`${BUILD_USER}:${BUILD_USER}`, release]);
    const tag = `v${version}`;
    const clone = ["clone", "--depth=1", `--branch=${tag}`, DEFAULT_SOURCE_URL, "."];
    await this.build(release, "git", ...clone);
    const manifest = readFileSync(path.join(release, "package.json"), "utf8");
    const { version: fetched } = JSON.parse(manifest) as { version?: unknown };
    if (fetched !== version) throw new Error(`The tag ${tag} holds another version`);
    // As in the Dockerfile: no dependency needs its install script.
    await this.build(release, "npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund");
    await this.build(release, "npm", "run", "build");
    await this.build(release, "npm", "prune", "--omit=dev", "--ignore-scripts", "--no-audit");
    // From here only root can change the code.
    await run("chown", ["--recursive", "--no-dereference", "root:root", release]);
    await run("chmod", ["--recursive", "u=rwX,go=rX", release]);
    return version;
  }

  /** Older releases go, so that the disk does not fill up with them. */
  async keepPrevious(_releases: string, previous: string, next: string): Promise<void> {
    for (const name of readdirSync(this.releases)) {
      if (name !== previous && name !== next) {
        rmSync(path.join(this.releases, name), { recursive: true, force: true });
      }
    }
  }

  /** Deletes a version that was not kept, as after a failed update. */
  async removeTag(_releases: string, version: string): Promise<void> {
    if (this.installedVersion() !== version) await this.discard(version);
  }

  /** Points `current` to this version and restarts the app. Throws unless it becomes healthy. */
  async start(_releases: string, version: string): Promise<void> {
    const link = `${this.current}.partial`;
    rmSync(link, { recursive: true, force: true });
    symlinkSync(path.join("releases", version), link);
    renameSync(link, this.current);
    await this.setup.run("systemctl", ["restart", SERVICE]);
    await this.waitUntilHealthy();
  }

  async stop(): Promise<void> {
    await this.setup.run("systemctl", ["stop", SERVICE]);
  }

  private release(version: string): string {
    return path.join(this.releases, version);
  }

  private async waitUntilHealthy(): Promise<void> {
    // Before version 257, systemd does not always start again from 0 after a stop.
    let earlierRestarts: number | null = null;
    await waitUntilHealthy(async () => {
      const shown = await this.setup.run("systemctl", [
        "show",
        "--property=ActiveState,NRestarts",
        SERVICE,
      ]);
      const state = /^ActiveState=(.*)$/m.exec(shown)?.[1];
      if (state === "failed" || state === "inactive") throw new Error(`${SERVICE} is ${state}`);
      const restarts = Number(/^NRestarts=(\d+)$/m.exec(shown)?.[1]);
      earlierRestarts ??= restarts;
      if (restarts - earlierRestarts >= MAX_RESTARTS) {
        throw new Error(`${SERVICE} keeps restarting`);
      }
      return this.setup.isHealthy();
    }, HEALTH_TIMEOUT_MS);
  }

  /** The build is stopped first: root must not delete a folder that another user still changes. */
  private async discard(version: string): Promise<void> {
    await this.setup.run("systemctl", ["stop", BUILD_SLICE]);
    rmSync(this.release(version), { recursive: true, force: true });
  }

  /**
   * One step of a build, which runs code of npm packages: as a user that owns nothing else, in a
   * temporary unit that sees neither the data nor the settings and can write only to this release.
   */
  private async build(release: string, program: string, ...args: string[]): Promise<void> {
    const properties = [
      `ReadWritePaths=${release}`,
      `InaccessiblePaths=-${DATA_DIR} -${path.dirname(JOURNAL_FILE)} -/etc/demain`,
      "ProtectSystem=strict",
      "ProtectHome=yes",
      "PrivateTmp=yes",
      "PrivateDevices=yes",
      "NoNewPrivileges=yes",
      "RestrictSUIDSGID=yes",
      "CapabilityBoundingSet=",
      "UMask=0022",
      `RuntimeMaxSec=${BUILD_STEP_LIMIT_MS / 1000}`,
      // Short of memory, the server must stop the build and not the app.
      "OOMScoreAdjust=500",
      "Nice=10",
      "SyslogIdentifier=demain-build",
      "PartOf=demain-updater.service",
    ];
    await this.setup.run(
      "systemd-run",
      [
        "--quiet",
        "--wait",
        "--collect",
        `--slice=${BUILD_SLICE}`,
        `--uid=${BUILD_USER}`,
        `--gid=${BUILD_USER}`,
        `--working-directory=${release}`,
        "--setenv=HOME=/tmp",
        "--setenv=npm_config_update_notifier=false",
        ...properties.map((property) => `--property=${property}`),
        `/usr/bin/${program}`,
        ...args,
      ],
      // The unit stops itself first.
      BUILD_STEP_LIMIT_MS + 60_000,
    );
  }
}

/** A redirect is an error: the app must not send the updater anywhere else. */
export async function isAppHealthy(port: string): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`, {
      redirect: "error",
      signal: AbortSignal.timeout(HEALTH_REQUEST_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.ok;
  } catch {
    return false;
  }
}

export function systemdOptions() {
  return {
    dataDir: DATA_DIR,
    journalFile: JOURNAL_FILE,
    installation: new SystemdInstallation({
      root: ROOT,
      run: runCommand,
      isHealthy: () => isAppHealthy(process.env.PORT || "3000"),
    }),
  } satisfies Omit<UpdaterOptions, "log">;
}
