import { isVersion } from "./app-version.ts";

/**
 * What the app and the updater tell each other through two files of the data directory (ADR-029).
 * Neither trusts the other: each file is parsed here, and a request holds nothing that is run.
 * Nothing here knows Docker, and nothing is imported from npm: the updater has no packages.
 */
export const REQUEST_FILE_NAME = "update-request.json";
export const STATUS_FILE_NAME = "update-status.json";

export const RUNNING_STATES = ["downloading", "restarting", "rollingBack"] as const;
/**
 * Why an update failed. After `setup` and `download` nothing was changed, after `start` the previous
 * version is back. `rollback`: it could not be put back. `interrupted`: the updater lost track.
 */
const FAILURE_REASONS = ["setup", "download", "start", "rollback", "interrupted"] as const;

type RunningState = (typeof RUNNING_STATES)[number];
export type UpdateFailure = (typeof FAILURE_REASONS)[number];

export type UpdateProgress =
  | { state: "idle" }
  | { state: RunningState; version: string }
  | { state: "succeeded"; version: string; finishedAt: Date }
  | { state: "failed"; version: string; finishedAt: Date; reason: UpdateFailure };

/** What Settings shows. `waiting`: asked, and the updater has not started yet. */
export type UpdaterView = UpdateProgress | { state: "waiting"; version: string };
export type RunningUpdateStep = Extract<UpdaterView, { state: RunningState | "waiting" }>;

export interface UpdateRequest {
  version: string;
  requestedAt: Date;
}

export interface UpdaterStatus {
  /** Rewritten every few seconds: this is how the updater signals its presence. */
  seenAt: Date;
  progress: UpdateProgress;
}

export const HEARTBEAT_MS = 10_000;
const PRESENCE_MS = 60_000;
/** Past this age a request was left by a crash: it must not restart the app hours later. */
const REQUEST_LIFETIME_MS = 2 * 60_000;
// Both files are written by the same machine, but its clock can be corrected in between.
const CLOCK_TOLERANCE_MS = 5_000;

function isRecent(date: Date, lifetime: number, now: Date): boolean {
  const age = now.getTime() - date.getTime();
  return age >= -CLOCK_TOLERANCE_MS && age <= lifetime;
}

export function isRequestPending(
  request: UpdateRequest | null,
  now: Date,
): request is UpdateRequest {
  return request !== null && isRecent(request.requestedAt, REQUEST_LIFETIME_MS, now);
}

export function isUpdaterPresent(status: UpdaterStatus | null, now: Date): boolean {
  return status !== null && isRecent(status.seenAt, PRESENCE_MS, now);
}

export function isRunning(
  progress: UpdateProgress,
): progress is Extract<UpdateProgress, { state: RunningState }> {
  return isOneOf(RUNNING_STATES, progress.state);
}

/** The step to show while an update is asked for or runs. */
export function runningStepOf(view: UpdaterView | null): RunningUpdateStep | null {
  return view !== null && (view.state === "waiting" || isRunning(view)) ? view : null;
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return (values as readonly unknown[]).includes(value);
}

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? { ...value } : null;
  } catch {
    return null;
  }
}

function parseDate(value: unknown): Date | null {
  const date = typeof value === "string" ? new Date(value) : null;
  return date !== null && !Number.isNaN(date.getTime()) ? date : null;
}

/** Null for anything but a version and a date. */
export function parseRequest(text: string): UpdateRequest | null {
  const { version, requestedAt } = parseObject(text) ?? {};
  const date = parseDate(requestedAt);
  return typeof version === "string" && isVersion(version) && date !== null
    ? { version, requestedAt: date }
    : null;
}

function parseProgress(fields: Record<string, unknown>): UpdateProgress | null {
  const { state, version, reason } = fields;
  if (state === "idle") return { state };
  if (typeof version !== "string" || !isVersion(version)) return null;
  if (isOneOf(RUNNING_STATES, state)) return { state, version };
  const finishedAt = parseDate(fields.finishedAt);
  if (finishedAt === null) return null;
  if (state === "succeeded") return { state, version, finishedAt };
  return state === "failed" && isOneOf(FAILURE_REASONS, reason)
    ? { state, version, finishedAt, reason }
    : null;
}

export function parseStatus(text: string): UpdaterStatus | null {
  const fields = parseObject(text) ?? {};
  const seenAt = parseDate(fields.seenAt);
  const progress = parseProgress(fields);
  return seenAt === null || progress === null ? null : { seenAt, progress };
}

export function formatStatus({ seenAt, progress }: UpdaterStatus): string {
  return JSON.stringify({ seenAt, ...progress });
}
