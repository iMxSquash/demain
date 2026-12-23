import { createHash, randomBytes } from "node:crypto";
import path from "node:path";

import { expect, test } from "@playwright/test";
import Database from "better-sqlite3";

import { tokenColor } from "./colors";
import { expectSignInCard } from "./layout";
import { OWNER_PASSWORD } from "./owner";

test.use({ storageState: { cookies: [], origins: [] } });

/** A session past the password step only, as the second factor page requires. */
function addPendingSession() {
  const token = randomBytes(32).toString("base64url");
  const id = createHash("sha256").update(token).digest("hex");
  const db = new Database(path.join(process.env.DEMAIN_E2E_DATA_DIR!, "demain.db"));
  const now = new Date();
  db.prepare(
    "INSERT INTO sessions (id, created_at, last_seen_at, expires_at, mfa_pending) VALUES (?, ?, ?, ?, 1)",
  ).run(id, now.toISOString(), now.toISOString(), new Date(+now + 5 * 60_000).toISOString());
  return {
    token,
    remove() {
      db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
      db.close();
    },
  };
}

test("sign in is one card in the middle of the screen, at every width", async ({ page }) => {
  await page.goto("/login");
  await expectSignInCard(page, { title: "Sign in", fields: ["Password"], submit: "Sign in" });
});

test("the second factor is one card in the middle of the screen, at every width", async ({
  page,
  context,
  baseURL,
}) => {
  const session = addPendingSession();
  try {
    await context.addCookies([
      {
        name: "__Host-demain_session",
        value: session.token,
        // `url` gives a host-only cookie on path "/", as the prefix requires. Over https, or Chromium
        // refuses a Secure cookie; it still sends it to http://localhost.
        url: baseURL!.replace("http:", "https:"),
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.goto("/login/totp");
    await expectSignInCard(page, { title: "Second factor", fields: ["Code"], submit: "Verify" });
  } finally {
    session.remove();
  }
});

test("sign in works with the keyboard alone, after a refused password", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("Password", { exact: true });

  await test.step("a wrong password is refused in an alert, without blaming a field", async () => {
    await expect(password).toBeFocused();
    await page.keyboard.type("not-the-password-of-anyone");
    await page.keyboard.press("Enter");
    const alert = page.getByRole("alert").filter({ hasText: "Invalid credentials" });
    await expect(alert).toBeVisible();
    await expect(alert.getByText("Error.", { exact: true })).toHaveCSS(
      "color",
      await tokenColor(page, "--color-negative"),
    );
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator("[aria-invalid]")).toHaveCount(0);
  });

  await test.step("the right password then opens the home page", async () => {
    await expect(password).toBeFocused();
    await expect(password).toHaveValue("");
    await page.keyboard.type(OWNER_PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/");
  });
});

test("sign in fades in, and nothing moves with reduced motion", async ({ page }) => {
  // Sampled on every frame from the first one: an entrance is over before a later read.
  await page.addInitScript(() => {
    const seen = new Set<string>();
    Object.assign(window, { movingAnimations: seen });
    const sample = () => {
      for (const animation of document.getAnimations()) {
        const duration = Number(animation.effect?.getComputedTiming().duration);
        if (duration > 0) {
          const name = (animation as CSSAnimation).animationName ?? animation.constructor.name;
          seen.add(`${name} ${duration} ms`);
        }
      }
      requestAnimationFrame(sample);
    };
    sample();
  });
  // The first case proves that the sampler sees the entrance.
  for (const [reducedMotion, expected] of [
    ["no-preference", ["motion-enter 200 ms"]],
    ["reduce", []],
  ] as const) {
    await test.step(`reduced motion: ${reducedMotion}`, async () => {
      await page.emulateMedia({ reducedMotion });
      await page.goto("/login");
      await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
      // Two frames after the page is usable, so the sampler has seen what hydration started.
      await page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      const moving = await page.evaluate(() => [
        ...(window as unknown as { movingAnimations: Set<string> }).movingAnimations,
      ]);
      expect(moving).toEqual(expected);
    });
  }
});
