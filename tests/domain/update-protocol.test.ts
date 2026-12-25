import { describe, expect, it } from "vitest";

import {
  formatStatus,
  isRequestPending,
  isUpdaterPresent,
  parseRequest,
  parseStatus,
  type UpdateProgress,
} from "../../src/domain/update-protocol";

const NOW = new Date("2026-12-25T12:00:00.000Z");
const secondsAgo = (seconds: number) => new Date(NOW.getTime() - seconds * 1000);

describe("update request", () => {
  it("is a version and a date, and nothing else is kept", () => {
    const text = `{"version":"0.2.0","requestedAt":"${NOW.toISOString()}","command":"rm -rf /"}`;

    expect(parseRequest(text)).toEqual({ version: "0.2.0", requestedAt: NOW });
  });

  it.each([
    ["not JSON", "0.2.0"],
    ["null", "null"],
    ["no version", `{"requestedAt":"${NOW.toISOString()}"}`],
    ["no date", '{"version":"0.2.0"}'],
    ["an impossible date", '{"version":"0.2.0","requestedAt":"soon"}'],
    ["a tag", `{"version":"latest","requestedAt":"${NOW.toISOString()}"}`],
    ["an option", `{"version":"--help","requestedAt":"${NOW.toISOString()}"}`],
    ["a command", `{"version":"0.2.0; reboot","requestedAt":"${NOW.toISOString()}"}`],
    ["a list", `{"version":["0.2.0"],"requestedAt":"${NOW.toISOString()}"}`],
  ])("is refused with %s", (_, text) => {
    expect(parseRequest(text)).toBeNull();
  });

  it("is pending for two minutes, then counts as left by a crash", () => {
    const request = (requestedAt: Date) => ({ version: "0.2.0", requestedAt });

    expect(isRequestPending(null, NOW)).toBe(false);
    expect(isRequestPending(request(secondsAgo(120)), NOW)).toBe(true);
    expect(isRequestPending(request(secondsAgo(121)), NOW)).toBe(false);
    expect(isRequestPending(request(secondsAgo(-60)), NOW)).toBe(false);
  });
});

describe("updater status", () => {
  it.each<UpdateProgress>([
    { state: "idle" },
    { state: "downloading", version: "0.2.0" },
    { state: "restarting", version: "0.2.0" },
    { state: "rollingBack", version: "0.2.0" },
    { state: "succeeded", version: "0.2.0", finishedAt: secondsAgo(3) },
    { state: "failed", version: "0.2.0", finishedAt: secondsAgo(3), reason: "start" },
  ])("reads back what was written: $state", (progress) => {
    expect(parseStatus(formatStatus({ seenAt: NOW, progress }))).toEqual({ seenAt: NOW, progress });
  });

  it.each([
    ["not JSON", ""],
    ["no presence", '{"state":"idle"}'],
    ["an unknown state", `{"seenAt":"${NOW.toISOString()}","state":"thinking","version":"0.2.0"}`],
    ["no version", `{"seenAt":"${NOW.toISOString()}","state":"downloading"}`],
    ["no end", `{"seenAt":"${NOW.toISOString()}","state":"succeeded","version":"0.2.0"}`],
    [
      "an unknown reason",
      `{"seenAt":"${NOW.toISOString()}","state":"failed","version":"0.2.0","finishedAt":"${NOW.toISOString()}","reason":"bad luck"}`,
    ],
  ])("is refused with %s", (_, text) => {
    expect(parseStatus(text)).toBeNull();
  });

  it("signals a presence for one minute", () => {
    const seen = (seenAt: Date) => ({ seenAt, progress: { state: "idle" } as const });

    expect(isUpdaterPresent(null, NOW)).toBe(false);
    expect(isUpdaterPresent(seen(secondsAgo(60)), NOW)).toBe(true);
    expect(isUpdaterPresent(seen(secondsAgo(61)), NOW)).toBe(false);
    expect(isUpdaterPresent(seen(secondsAgo(-3600)), NOW)).toBe(false);
  });
});
