import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      // Tests run in node without rendering: .tsx views are covered by the Playwright specs.
      include: ["src/**/*.ts"],
      reporter: ["text-summary", "lcov"],
    },
  },
});
