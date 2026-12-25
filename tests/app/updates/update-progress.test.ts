import { describe, expect, it } from "vitest";

import { runningStepOf } from "../../../src/domain/update-protocol";
import {
  decideProgressPoll,
  isProgressStalled,
  STALLED_AFTER_MS,
} from "../../../src/app/updates/update-progress";

describe("runningStepOf", () => {
  it("returns null when there is no updater or no update is running", () => {
    const finishedAt = new Date("2026-12-25T10:00:00Z");

    expect(runningStepOf(null)).toBeNull();
    expect(runningStepOf({ state: "idle" })).toBeNull();
    expect(runningStepOf({ state: "succeeded", version: "0.2.0", finishedAt })).toBeNull();
    expect(
      runningStepOf({ state: "failed", version: "0.2.0", finishedAt, reason: "start" }),
    ).toBeNull();
  });

  it.each(["waiting", "downloading", "restarting", "rollingBack"] as const)(
    "returns the running step for %s",
    (state) => {
      expect(runningStepOf({ state, version: "99.0.0" })).toEqual({ state, version: "99.0.0" });
    },
  );
});

describe("decideProgressPoll", () => {
  const ok = (body: unknown) => ({ status: 200, redirected: false, ok: true, body });

  it("reloads when the session is missing or the proxy redirected", () => {
    expect(
      decideProgressPoll({ status: 401, redirected: false, ok: false, body: null }, "0.1.0"),
    ).toEqual({ kind: "reload" });
    expect(
      decideProgressPoll({ status: 200, redirected: true, ok: true, body: null }, "0.1.0"),
    ).toEqual({ kind: "reload" });
  });

  it("retries on non-OK answers such as proxy gateway errors during a restart", () => {
    expect(
      decideProgressPoll({ status: 502, redirected: false, ok: false, body: null }, "0.1.0"),
    ).toEqual({ kind: "retry" });
    expect(
      decideProgressPoll({ status: 503, redirected: false, ok: false, body: null }, "0.1.0"),
    ).toEqual({ kind: "retry" });
  });

  it("retries when a 200 response does not hold a valid progress payload", () => {
    expect(decideProgressPoll(ok(null), "0.1.0")).toEqual({ kind: "retry" });
    expect(decideProgressPoll(ok("html"), "0.1.0")).toEqual({ kind: "retry" });
    expect(decideProgressPoll(ok({ installed: "", updater: null }), "0.1.0")).toEqual({
      kind: "retry",
    });
    expect(decideProgressPoll(ok({ installed: "0.1.0" }), "0.1.0")).toEqual({ kind: "retry" });
    expect(decideProgressPoll(ok({ installed: "0.1.0", updater: 42 }), "0.1.0")).toEqual({
      kind: "retry",
    });
    expect(decideProgressPoll(ok({ installed: "0.1.0", updater: {} }), "0.1.0")).toEqual({
      kind: "retry",
    });
    expect(
      decideProgressPoll(ok({ installed: "0.1.0", updater: { state: "unknown" } }), "0.1.0"),
    ).toEqual({ kind: "retry" });
    expect(
      decideProgressPoll(ok({ installed: "0.1.0", updater: { state: "downloading" } }), "0.1.0"),
    ).toEqual({ kind: "retry" });
    expect(
      decideProgressPoll(
        ok({ installed: "0.1.0", updater: { state: "waiting", version: "" } }),
        "0.1.0",
      ),
    ).toEqual({ kind: "retry" });
  });

  it.each(["waiting", "downloading", "restarting", "rollingBack"] as const)(
    "updates the displayed step for running state %s",
    (state) => {
      expect(
        decideProgressPoll(
          ok({ installed: "0.1.0", updater: { state, version: "99.0.0" } }),
          "0.1.0",
        ),
      ).toEqual({ kind: "step", step: { state, version: "99.0.0" } });
    },
  );

  it("refreshes when the update ends on the same installed version, or when the updater disappears", () => {
    expect(decideProgressPoll(ok({ installed: "0.1.0", updater: null }), "0.1.0")).toEqual({
      kind: "refresh",
    });
    expect(
      decideProgressPoll(ok({ installed: "0.1.0", updater: { state: "idle" } }), "0.1.0"),
    ).toEqual({ kind: "refresh" });
    expect(
      decideProgressPoll(
        ok({
          installed: "0.1.0",
          updater: {
            state: "failed",
            version: "99.0.0",
            finishedAt: "2026-12-25T10:00:00Z",
            reason: "start",
          },
        }),
        "0.1.0",
      ),
    ).toEqual({ kind: "refresh" });
    expect(
      decideProgressPoll(
        ok({
          installed: "0.1.0",
          updater: { state: "succeeded", version: "0.1.0", finishedAt: "2026-12-25T10:00:00Z" },
        }),
        "0.1.0",
      ),
    ).toEqual({ kind: "refresh" });
  });

  it("reloads when the update ends and the server runs a different version", () => {
    expect(
      decideProgressPoll(
        ok({
          installed: "99.0.0",
          updater: { state: "succeeded", version: "99.0.0", finishedAt: "2026-12-25T10:00:00Z" },
        }),
        "0.1.0",
      ),
    ).toEqual({ kind: "reload" });
    expect(decideProgressPoll(ok({ installed: "99.0.0", updater: null }), "0.1.0")).toEqual({
      kind: "reload",
    });
  });
});

describe("isProgressStalled", () => {
  it("becomes true after ten minutes without a valid answer", () => {
    const start = 1_000_000;
    expect(isProgressStalled(start, start + STALLED_AFTER_MS - 1)).toBe(false);
    expect(isProgressStalled(start, start + STALLED_AFTER_MS)).toBe(true);
    expect(isProgressStalled(start, start + STALLED_AFTER_MS + 60_000)).toBe(true);
  });
});
