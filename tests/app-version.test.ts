import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { APP_VERSION } from "../src/app-version";

it("gives the version written in package.json", () => {
  const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };

  expect(APP_VERSION).toBe(manifest.version);
});
