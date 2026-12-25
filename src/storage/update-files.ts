import {
  lchownSync,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  formatStatus,
  isRequestPending,
  isRunning,
  isUpdaterPresent,
  parseRequest,
  parseStatus,
  REQUEST_FILE_NAME,
  STATUS_FILE_NAME,
  type UpdateProgress,
  type UpdateRequest,
  type UpdaterStatus,
} from "../domain/update-protocol.ts";

const MAX_FILE_BYTES = 1024;

/**
 * Null when the file is missing or is not a small regular file. No link is followed and opening never
 * waits: the updater reads as root in a directory the app can write to.
 */
function readSmallFile(file: string): string | null {
  let descriptor: number;
  try {
    descriptor = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch {
    return null;
  }
  try {
    const { size } = fstatSync(descriptor);
    if (!fstatSync(descriptor).isFile() || size > MAX_FILE_BYTES) return null;
    const buffer = Buffer.alloc(MAX_FILE_BYTES);
    return buffer.toString("utf8", 0, readSync(descriptor, buffer, 0, MAX_FILE_BYTES, 0));
  } finally {
    closeSync(descriptor);
  }
}

/** Renamed once complete, so the other side never reads half a file. */
function writeWhole(dataDir: string, name: string, text: string): void {
  const file = path.join(dataDir, name);
  const partial = `${file}.partial`;
  rmSync(partial, { force: true });
  // `wx` refuses a link put there in the meantime.
  writeFileSync(partial, text, { flag: "wx", mode: 0o644 });
  giveToOwner(partial, dataDir);
  renameSync(partial, file);
}

/** The updater runs as root: what it writes must stay usable by the user the app runs as. */
export function giveToOwner(file: string, dataDir: string): void {
  if (process.getuid?.() !== 0) return;
  const { uid, gid } = lstatSync(dataDir);
  // Not `chown`: the app could swap the file for a link to the Docker socket.
  lchownSync(file, uid, gid);
}

/** Null when there is none to run: missing, unreadable or left by a crash. */
export function readPendingRequest(dataDir: string, now: Date): UpdateRequest | null {
  const text = readSmallFile(path.join(dataDir, REQUEST_FILE_NAME));
  const request = text === null ? null : parseRequest(text);
  return isRequestPending(request, now) ? request : null;
}

/** Whatever it holds, a folder included: nothing the app can write may block the updater. */
export function removeRequest(dataDir: string): void {
  rmSync(path.join(dataDir, REQUEST_FILE_NAME), { recursive: true, force: true });
}

export function readUpdaterStatus(dataDir: string): UpdaterStatus | null {
  const text = readSmallFile(path.join(dataDir, STATUS_FILE_NAME));
  return text === null ? null : parseStatus(text);
}

export function writeUpdaterStatus(dataDir: string, status: UpdaterStatus): void {
  writeWhole(dataDir, STATUS_FILE_NAME, formatStatus(status));
}

/** What Settings shows. `waiting`: asked, and the updater has not started yet. Null: no updater. */
export type UpdaterView = UpdateProgress | { state: "waiting"; version: string };

export function readUpdaterView(dataDir: string, now: Date): UpdaterView | null {
  const status = readUpdaterStatus(dataDir);
  if (status === null || !isUpdaterPresent(status, now)) return null;
  const request = isRunning(status.progress) ? null : readPendingRequest(dataDir, now);
  return request === null ? status.progress : { state: "waiting", version: request.version };
}

export function isUpdateRunning(view: UpdaterView): boolean {
  return view.state === "waiting" || isRunning(view);
}

/**
 * Asks the updater for this version. Refused without an updater or while an update runs. A request
 * left by a crash is replaced. No `await` between the check and the write: two clicks cannot both pass.
 */
export function requestUpdate(
  dataDir: string,
  version: string,
  now: Date,
): "requested" | "noUpdater" | "running" {
  const view = readUpdaterView(dataDir, now);
  if (view === null) return "noUpdater";
  if (isUpdateRunning(view)) return "running";
  writeWhole(dataDir, REQUEST_FILE_NAME, JSON.stringify({ version, requestedAt: now }));
  return "requested";
}
