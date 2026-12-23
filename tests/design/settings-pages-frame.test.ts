import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(process.cwd(), "src/app", file), "utf8");

describe("settings, security and backup take their look from the shared components (#333)", () => {
  it.each(["settings/page.tsx", "security/page.tsx", "backup/page.tsx"])(
    "%s uses the inner page template, in its narrow width, with a card per section",
    (file) => {
      const source = read(file);

      expect(source).toContain('<Page width="narrow">');
      expect(source).toContain("<PageHeader");
      expect(source).not.toMatch(/<(main|section|h1|h2)\b/);
      expect(source.match(/<PageSection[^>]* card/g)).toHaveLength(
        source.match(/<PageSection\b/g)!.length,
      );
    },
  );

  it.each([
    "settings/page.tsx",
    "settings/default-payment-mode-form.tsx",
    "security/page.tsx",
    "security/enroll-totp-form.tsx",
    "backup/page.tsx",
    "backup/download-form.tsx",
    "backup/restore-form.tsx",
  ])("%s writes no weight, field radius or page title of its own", (file) => {
    expect(read(file)).not.toMatch(/font-medium|rounded-control|text-heading|bg-surface/);
  });
});
