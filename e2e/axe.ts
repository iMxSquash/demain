import { readFileSync } from "node:fs";
import path from "node:path";

import type { Page } from "@playwright/test";

const AXE_SOURCE = readFileSync(
  path.join(process.cwd(), "node_modules/axe-core/axe.min.js"),
  "utf8",
);

interface AxeViolation {
  id: string;
  impact?: string | null;
  help: string;
  nodes: Array<{ target: string[] }>;
}

/** The serious and critical axe violations of the page as it is now. */
export function seriousViolations(page: Page) {
  return page.evaluate(async (source) => {
    if (!("axe" in window)) {
      // Copy the request nonce from Next.js scripts so the strict CSP allows the inline script.
      const nonce = Array.from(document.scripts, (script) => script.nonce).find(Boolean);
      const script = document.createElement("script");
      if (nonce) script.nonce = nonce;
      script.textContent = source;
      document.head.append(script);
    }
    const { axe } = window as unknown as {
      axe: { run: () => Promise<{ violations: AxeViolation[] }> };
    };
    const results = await axe.run();
    return results.violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        help: violation.help,
        targets: violation.nodes.map((node) => node.target),
      }));
  }, AXE_SOURCE);
}
