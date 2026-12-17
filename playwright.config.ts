import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

import { ownerState } from "./e2e/owner";

// Port 3100 and a fresh data directory: a dev server on :3000 may hold real data.
const PORT = 3100;
// Kept in the environment so the workers, which load this file again, reuse it.
const dataDir = (process.env.DEMAIN_E2E_DATA_DIR ??= mkdtempSync(
  path.join(tmpdir(), "demain-e2e-"),
));

const FRESH_SPECS = /(setup|font)\.spec\.ts$/;

export default defineConfig({
  testDir: "e2e",
  // The specs share one instance: an outflow added by one changes the balance another measures.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "en-US",
    trace: "retain-on-failure",
  },
  // The specs of a fresh instance run first; `owner` then creates the owner once, and the other
  // specs start signed in with its session.
  projects: [
    { name: "fresh", testMatch: FRESH_SPECS, use: { ...devices["Desktop Chrome"] } },
    { name: "owner", testMatch: /owner\.setup\.ts$/, dependencies: ["fresh"] },
    {
      name: "chromium",
      testIgnore: FRESH_SPECS,
      dependencies: ["owner"],
      use: { ...devices["Desktop Chrome"], storageState: ownerState() },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/setup`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DEMAIN_DATA_DIR: dataDir,
      NEXT_TELEMETRY_DISABLED: "1",
      DEMAIN_SETUP_TOKEN: "e2e-setup-token-not-a-secret-0123456789",
    },
  },
});
