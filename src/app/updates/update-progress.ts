import { isRunning, type UpdateFailure } from "../../domain/update-protocol";
import type { UpdaterView } from "../../storage/update-files";

export const POLL_INTERVAL_MS = 2_000;
export const POLL_TIMEOUT_MS = 5_000;
export const STALLED_AFTER_MS = 10 * 60_000;

export type RunningUpdateStep = Extract<
  UpdaterView,
  { state: "waiting" | "downloading" | "restarting" | "rollingBack" }
>;

export interface LastUpdate {
  version: string;
  failure: UpdateFailure | null;
}

export interface ProgressResponse {
  status: number;
  redirected: boolean;
  ok: boolean;
  body: unknown;
}

export type PollDecision =
  | { kind: "step"; step: RunningUpdateStep }
  | { kind: "reload" }
  | { kind: "refresh" }
  | { kind: "retry" };

const RUNNING_STEP_STATES = new Set<string>([
  "waiting",
  "downloading",
  "restarting",
  "rollingBack",
]);
const FINISHED_STATES = new Set<string>(["idle", "succeeded", "failed"]);

/** The step shown while an update runs, or null when nothing is running. */
export function runningStepOf(updater: UpdaterView | null): RunningUpdateStep | null {
  if (updater === null) return null;
  if (updater.state === "waiting") return updater;
  return isRunning(updater) ? updater : null;
}

/**
 * Decides what the Updates section does with an answer from `GET /updates/progress`.
 * Non-OK answers and non-JSON proxy pages during a restart are expected and simply retried.
 */
export function decideProgressPoll(response: ProgressResponse, pageVersion: string): PollDecision {
  // A 401 or a proxy redirect means the session ended or must be checked again.
  if (response.status === 401 || response.redirected) return { kind: "reload" };
  if (!response.ok) return { kind: "retry" };

  if (typeof response.body !== "object" || response.body === null) return { kind: "retry" };
  const { installed, updater } = response.body as { installed?: unknown; updater?: unknown };
  if (typeof installed !== "string" || installed.length === 0) return { kind: "retry" };

  const settled: PollDecision =
    installed !== pageVersion ? { kind: "reload" } : { kind: "refresh" };
  if (updater === null) return settled;
  if (typeof updater !== "object" || updater === undefined) return { kind: "retry" };

  const { state, version } = updater as { state?: unknown; version?: unknown };
  if (typeof state !== "string") return { kind: "retry" };
  if (RUNNING_STEP_STATES.has(state)) {
    if (typeof version !== "string" || version.length === 0) return { kind: "retry" };
    return {
      kind: "step",
      step: { state: state as RunningUpdateStep["state"], version },
    };
  }
  return FINISHED_STATES.has(state) ? settled : { kind: "retry" };
}

/** True once the server has not sent a valid progress payload for ten minutes. */
export function isProgressStalled(lastValidAt: number, now: number): boolean {
  return now - lastValidAt >= STALLED_AFTER_MS;
}
