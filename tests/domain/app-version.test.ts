import { describe, expect, it } from "vitest";

import { isDailyCheckDue, isNewerVersion, isVersion } from "../../src/domain/app-version";

describe("isNewerVersion", () => {
  // The order given by the Semantic Versioning 2.0.0 specification, section 11.
  const ORDERED = [
    "0.1.0-alpha",
    "0.1.0-alpha.1",
    "0.1.0-alpha.beta",
    "0.1.0-beta",
    "0.1.0-beta.2",
    "0.1.0-beta.11",
    "0.1.0-rc.1",
    "0.1.0",
    "0.1.1",
    "0.2.0",
    "0.10.0",
    "1.0.0",
  ];

  it("orders versions, pre-releases included", () => {
    for (const [i, installed] of ORDERED.entries()) {
      for (const [j, candidate] of ORDERED.entries()) {
        expect(isNewerVersion(candidate, installed), `${candidate} over ${installed}`).toBe(j > i);
      }
    }
  });

  it("does not count the build metadata", () => {
    expect(isNewerVersion("1.0.0+build.2", "1.0.0+build.1")).toBe(false);
    expect(isNewerVersion("1.0.1", "1.0.0+fork")).toBe(true);
  });

  it("finds no update when one side is not a version", () => {
    expect(isNewerVersion("latest", "0.1.0")).toBe(false);
    expect(isNewerVersion("0.2.0", "dev")).toBe(false);
  });
});

describe("isVersion", () => {
  it.each(["0.1.0", "10.20.30", "1.0.0-rc.1", "1.0.0-0a", "1.0.0+build.01"])(
    "accepts %s",
    (text) => {
      expect(isVersion(text)).toBe(true);
    },
  );

  it.each([
    "",
    "1.0",
    "v1.0.0",
    "01.0.0",
    "1.0.0-01",
    "1.0.0-",
    "1.0.0/../../evil",
    "1.0.0\n",
    `1.0.0-${"a".repeat(80)}`,
  ])("refuses %j", (text) => {
    expect(isVersion(text)).toBe(false);
  });
});

describe("isDailyCheckDue", () => {
  const now = new Date("2026-12-25T12:00:00Z");

  it.each([
    ["never checked", null, true],
    ["24 hours and 1 ms ago", new Date("2026-12-24T11:59:59.999Z"), true],
    ["exactly 24 hours ago", new Date("2026-12-24T12:00:00Z"), false],
    ["an hour ago", new Date("2026-12-25T11:00:00Z"), false],
    ["dated in the future", new Date("2026-12-26T12:00:00Z"), true],
  ])("%s", (_, lastCheck, expected) => {
    expect(isDailyCheckDue(lastCheck, now)).toBe(expected);
  });
});
