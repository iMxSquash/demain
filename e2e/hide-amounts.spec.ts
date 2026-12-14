import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

const AXE_SOURCE = readFileSync(
  path.join(process.cwd(), "node_modules/axe-core/axe.min.js"),
  "utf8",
);

const banner = (page: Page) => page.getByRole("banner");
const hideButton = (page: Page) => banner(page).getByRole("button", { name: "Hide amounts" });
const showButton = (page: Page) => banner(page).getByRole("button", { name: "Show amounts" });

async function openCheckingTable(page: Page) {
  const region = page.getByRole("region", { name: "Data table, Checking" });
  if (!(await region.isVisible())) {
    await page.getByText("Data table, Checking").click();
  }
  const amount = region.locator("[data-amount]").first();
  await expect(amount).toBeVisible();
  return amount;
}

async function createScenario(page: Page, name: string): Promise<string> {
  await page.goto("/simulations");
  await page.getByLabel("Name of the new scenario").fill(name);
  await page.getByRole("button", { name: "Create scenario" }).click();
  await expect(page).toHaveURL(/\/simulations\/\d+$/);
  const match = /\/simulations\/(\d+)$/.exec(page.url());
  expect(match?.[1]).toBeTruthy();
  return match![1]!;
}

test("Hide amounts blurs figures via keyboard, persists across reloads and navigation, respects reduced motion, and passes axe", async ({
  page,
}, testInfo) => {
  const tag = `hide-amounts-${testInfo.workerIndex}-${Date.now()}`;
  const accountName = `Checking ${tag}`;
  const planAName = `Plan A ${tag}`;
  const planBName = `Plan B ${tag}`;

  await page.context().clearCookies({ name: "amounts" });

  // Seed one checking account and two draft scenarios through the UI.
  await page.goto("/accounts");
  await page.getByLabel("Name", { exact: true }).fill(accountName);
  // Use the current month so no completed historical month is added to the shared home chart.
  const openingDate = `${new Date().toISOString().slice(0, 7)}-01`;
  // Scoped to the add form: another openingDate input can be in the page while it streams.
  await page
    .getByRole("region", { name: "Add an account" })
    .locator('input[name="openingDate"]')
    .evaluate((input: HTMLInputElement, value: string) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    }, openingDate);
  await page.getByLabel("Opening balance", { exact: true }).fill("1000");
  await page.getByRole("button", { name: "Add account" }).click();
  await expect(page.getByText(accountName).first()).toBeVisible();

  const idA = await createScenario(page, planAName);
  const idB = await createScenario(page, planBName);
  const compareUrl = `/simulations/compare?s=${idA}&s=${idB}`;

  try {
    await test.step("pressing Hide amounts by keyboard blurs table amounts and updates button state", async () => {
      await page.goto(compareUrl);
      const amount = await openCheckingTable(page);
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(amount).toHaveCSS("filter", "none");
      await expect(amount).not.toHaveAttribute("aria-hidden", "true");

      await hideButton(page).focus();
      await expect(hideButton(page)).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(showButton(page)).toBeVisible();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      await expect(amount).toHaveCSS("filter", "blur(7px)");
      await expect(amount).toHaveAttribute("aria-hidden", "true");
    });

    await test.step("hidden state persists across reload and navigation to another page and back", async () => {
      await page.reload();
      await expect(showButton(page)).toBeVisible();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      const amountAfterReload = await openCheckingTable(page);
      await expect(amountAfterReload).toHaveCSS("filter", "blur(7px)");
      await expect(amountAfterReload).toHaveAttribute("aria-hidden", "true");

      await page.goto("/calendar");
      await expect(showButton(page)).toBeVisible();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");

      await page.goto(compareUrl);
      await expect(showButton(page)).toBeVisible();
      await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
      const amountAfterReturn = await openCheckingTable(page);
      await expect(amountAfterReturn).toHaveCSS("filter", "blur(7px)");
      await expect(amountAfterReturn).toHaveAttribute("aria-hidden", "true");
    });

    await test.step("pressing Show amounts by keyboard clears the blur and persists across reload", async () => {
      const amount = await openCheckingTable(page);

      await showButton(page).focus();
      await expect(showButton(page)).toBeFocused();
      await page.keyboard.press("Enter");

      await expect(hideButton(page)).toBeVisible();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(amount).toHaveCSS("filter", "none");
      await expect(amount).not.toHaveAttribute("aria-hidden", "true");

      await page.reload();
      await expect(hideButton(page)).toBeVisible();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
      const amountAfterReload = await openCheckingTable(page);
      await expect(amountAfterReload).toHaveCSS("filter", "none");
      await expect(amountAfterReload).not.toHaveAttribute("aria-hidden", "true");
    });

    await test.step("under reduced motion the blur transition duration is 0s", async () => {
      const amount = await openCheckingTable(page);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(amount).toHaveCSS("transition-duration", "0s");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    });

    await test.step("axe reports no serious or critical violations when amounts are hidden", async () => {
      await hideButton(page).focus();
      await page.keyboard.press("Enter");
      await expect(showButton(page)).toBeVisible();
      const amount = await openCheckingTable(page);
      await expect(amount).toHaveCSS("filter", "blur(7px)");

      const violations = await page.evaluate(async (source) => {
        if (!("axe" in window)) {
          // Copy the request nonce from Next.js scripts so the strict CSP allows the inline script.
          const nonce = Array.from(document.scripts, (script) => script.nonce).find(Boolean);
          const script = document.createElement("script");
          if (nonce) script.nonce = nonce;
          script.textContent = source;
          document.head.append(script);
        }
        const axe = (
          window as unknown as {
            axe: {
              run: () => Promise<{
                violations: Array<{
                  id: string;
                  impact?: string | null;
                  help: string;
                  nodes: Array<{ target: string[] }>;
                }>;
              }>;
            };
          }
        ).axe;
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

      expect(violations).toEqual([]);

      // Restore the shown state through the button so the cookie ends in the shown state.
      await showButton(page).focus();
      await page.keyboard.press("Enter");
      await expect(hideButton(page)).toBeVisible();
      await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
    });
  } finally {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.context().clearCookies({ name: "amounts" });
  }
});
