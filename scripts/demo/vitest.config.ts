import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Its own config, so that `npm test` never runs the seed.
export default defineConfig({
  root: fileURLToPath(new URL("../..", import.meta.url)),
  test: {
    include: ["scripts/demo/seed.test.ts"],
    environment: "node",
    // Show the summary even when an agent runs the seed (Vitest then hides passing logs).
    silent: false,
    // Password hashing and a few hundred writes per run outlast the default 5 s.
    testTimeout: 120_000,
  },
});
