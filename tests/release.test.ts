import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { APP_VERSION } from "../src/app-version";

const sections = readFileSync("CHANGELOG.md", "utf8").split(/^## /m).slice(1);

it("keeps an Unreleased section above the version of package.json", () => {
  expect(sections[0]).toMatch(/^\[Unreleased\]\n/);
  expect(sections[1]?.split("\n")[0]).toMatch(/^\[\d+\.\d+\.\d+\] - \d{4}-\d{2}-\d{2}$/);
  expect(sections[1]?.startsWith(`[${APP_VERSION}]`)).toBe(true);
});

it("opens the section of the version with the summary used as release notes", () => {
  const summary = sections[1]?.split(/^### /m)[0]?.split("\n").slice(1).join("\n").trim();

  expect(summary).toBeTruthy();
});

it("gives the lockfile the version of package.json", () => {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8")) as {
    version: string;
    packages: Record<string, { version?: string }>;
  };

  expect([lock.version, lock.packages[""]?.version]).toEqual([APP_VERSION, APP_VERSION]);
});
