import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

import {
  isRunning,
  type UpdateFailure,
  type UpdateProgress,
} from "../src/domain/update-protocol.ts";
import { listMigrationCopies } from "../src/storage/data-files.ts";
import {
  readPendingRequest,
  readUpdaterStatus,
  removeRequest,
  writeUpdaterStatus,
} from "../src/storage/update-files.ts";
import { asDataOwner } from "./as-data-owner.ts";
import { removeFailedDatabase, restoreDatabase } from "./restore-database.ts";

/** What a restarted updater needs to finish. Kept out of the data directory: the app writes there. */
interface Journal {
  /** `restored`: from there the previous version may have run, so its data is not replaced again. */
  phase: "restarting" | "rollingBack" | "restored";
  version: string;
  repository: string;
  previousImage: string;
  newImage: string;
  copiesBefore: string[];
}

/** Out of reach of the app. Kept by a volume with Docker, and by the unit with systemd. */
export const JOURNAL_FILE = "/var/lib/demain-updater/journal.json";

/** What the updater needs from Docker (`docker.ts`) or from systemd (`systemd.ts`). */
export interface Installation {
  /** Throws when the version cannot be installed. Changes nothing. */
  check(version: string): Promise<{ repository: string; previousImage: string }>;
  /** Gets the version ready without touching the one that runs. Returns what to start. */
  pull(repository: string, version: string): Promise<string>;
  keepPrevious(repository: string, previousImage: string, newImage: string): Promise<void>;
  /** Removes what only the update needed: called once it is over. */
  removeTag(repository: string, version: string): Promise<void>;
  /** Throws unless it becomes healthy. */
  start(repository: string, image: string): Promise<void>;
  stop(): Promise<void>;
}

export interface UpdaterOptions {
  dataDir: string;
  journalFile: string;
  installation: Installation;
  log: (message: string, error?: unknown) => void;
}

export class Updater {
  private progress: UpdateProgress = { state: "idle" };

  private readonly options: UpdaterOptions;

  constructor(options: UpdaterOptions) {
    this.options = options;
  }

  /** Rewrites the status, which also says that the updater is there. */
  signal(): void {
    try {
      const status = { seenAt: new Date(), progress: this.progress };
      this.inDataDir((dataDir) => writeUpdaterStatus(dataDir, status));
    } catch (error) {
      this.options.log("The status could not be written", error);
    }
  }

  /** Finishes or reports what a stop of the updater cut short, and keeps the last result on show. */
  async recover(): Promise<void> {
    const last = this.inDataDir(readUpdaterStatus)?.progress ?? this.progress;
    const journal = this.readJournal();
    if (journal !== null) {
      this.options.log(`Resuming the update to ${journal.version}`);
      await this.finish(journal);
    } else if (isRunning(last)) {
      // Nothing is changed before the journal is written.
      this.fail(last.version, last.state === "downloading" ? "download" : "interrupted");
    } else {
      this.publish(last);
    }
  }

  async runPendingRequest(): Promise<void> {
    const request = this.inDataDir((dataDir) => readPendingRequest(dataDir, new Date()));
    if (request === null) return this.inDataDir(removeRequest);

    this.options.log(`Update to ${request.version} requested`);
    await this.update(request.version);
  }

  async update(version: string): Promise<void> {
    const { installation } = this.options;
    // Before the request goes, so the app never sees a moment without an update.
    this.publish({ state: "downloading", version });
    this.inDataDir(removeRequest);

    let target: Awaited<ReturnType<Installation["check"]>>;
    try {
      target = await installation.check(version);
    } catch (error) {
      return this.fail(version, "setup", error);
    }

    let journal: Journal;
    try {
      const newImage = await installation.pull(target.repository, version);
      await installation.keepPrevious(target.repository, target.previousImage, newImage);
      this.inDataDir(removeFailedDatabase);
      const copiesBefore = this.inDataDir(listMigrationCopies);
      journal = { phase: "restarting", version, ...target, newImage, copiesBefore };
      this.writeJournal(journal);
    } catch (error) {
      this.fail(version, "download", error);
      return installation.removeTag(target.repository, version);
    }
    await this.finish(journal);
  }

  private async finish(journal: Journal): Promise<void> {
    const { installation, log } = this.options;
    const { version, repository } = journal;

    if (journal.phase === "restarting") {
      this.publish({ state: "restarting", version });
      try {
        await installation.start(repository, journal.newImage);
        this.removeJournal();
        this.publish({ state: "succeeded", version, finishedAt: new Date() });
        log(`Updated to ${version}`);
        await installation.removeTag(repository, version);
        return;
      } catch (error) {
        log(`Version ${version} did not start, putting the previous one back`, error);
      }
    }

    this.publish({ state: "rollingBack", version });
    try {
      await this.rollBack(journal);
      this.removeJournal();
      this.fail(version, "start");
    } catch (error) {
      this.removeJournal();
      this.fail(version, "rollback", error);
    }
    await installation.removeTag(repository, version);
  }

  private async rollBack(journal: Journal): Promise<void> {
    const { installation, log } = this.options;
    if (journal.phase !== "restored") {
      await installation.stop();
      if (journal.phase === "restarting") {
        // Once the app is stopped, so that a failed database found later comes from this rollback.
        this.inDataDir(removeFailedDatabase);
        this.writeJournal({ ...journal, phase: "rollingBack" });
      }
      if (this.inDataDir((dataDir) => restoreDatabase(dataDir, journal.copiesBefore))) {
        log("The copy made before the migrations is back in place");
      }
      this.writeJournal({ ...journal, phase: "restored" });
    }
    await installation.start(journal.repository, journal.previousImage);
  }

  private inDataDir<T>(work: (dataDir: string) => T): T {
    const { dataDir } = this.options;
    return asDataOwner(dataDir, () => work(dataDir));
  }

  private publish(progress: UpdateProgress): void {
    this.progress = progress;
    this.signal();
  }

  private fail(version: string, reason: UpdateFailure, error?: unknown): void {
    this.options.log(`The update to ${version} failed (${reason})`, error);
    this.publish({ state: "failed", version, finishedAt: new Date(), reason });
  }

  private readJournal(): Journal | null {
    try {
      return JSON.parse(readFileSync(this.options.journalFile, "utf8")) as Journal;
    } catch {
      return null;
    }
  }

  private writeJournal(journal: Journal): void {
    const partial = `${this.options.journalFile}.partial`;
    writeFileSync(partial, JSON.stringify(journal));
    renameSync(partial, this.options.journalFile);
  }

  private removeJournal(): void {
    rmSync(this.options.journalFile, { force: true });
  }
}
