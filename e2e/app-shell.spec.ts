import { expect, test, type Locator, type Page } from "@playwright/test";

const WIDTHS = [375, 768, 961, 1024, 1280, 1440] as const;
const WIDE_ITEMS = [
  "Overview",
  "Calendar",
  "Transactions",
  "Accounts",
  "Imports",
  "Planned",
  "Simulations",
  "Settings",
] as const;
const NARROW_ITEMS = ["Overview", "Calendar", "Accounts", "Simulations"] as const;

const banner = (page: Page) => page.getByRole("banner");
const capsule = (page: Page) => page.getByRole("navigation", { name: "Main" });
const logoLink = (page: Page) => banner(page).getByRole("link", { name: "Demain, home" });
const amountsButton = (page: Page) => banner(page).getByRole("button", { name: "Hide amounts" });
const themeButton = (page: Page) => banner(page).getByRole("button", { name: "Dark theme" });
const bannerSettings = (page: Page) => banner(page).getByRole("link", { name: "Settings" });
const addLink = (page: Page) => banner(page).getByRole("link", { name: "Add transaction" });

async function requireBox(locator: Locator) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function pageFadeStyle(page: Page) {
  // Template renders one wrapper div directly inside #content, wrapping <main>.
  return page
    .locator("#content > *")
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return { animationName: style.animationName, animationDuration: style.animationDuration };
    });
}

test("the Brume app shell adapts across widths, tracks the current route, toggles theme and stays keyboard-accessible", async ({
  page,
}) => {
  await test.step("top bar measures match the shell tokens across every width", async () => {
    // Measured on /calendar so layout checks stay isolated from unmigrated inner pages.
    await page.goto("/calendar");

    for (const width of WIDTHS) {
      const height = width < 761 ? 812 : 900;
      await page.setViewportSize({ width, height });

      const compact = width < 761;
      const narrow = width < 961;
      const expectedBarHeight = compact ? 64 : 72;
      const expectedLogoHeight = compact ? 24 : 28;
      const expectedButtonSize = compact ? 44 : 48;
      const expectedGap = compact ? 8 : 12;

      if (narrow) {
        await expect(bannerSettings(page)).toBeVisible();
      } else {
        await expect(bannerSettings(page)).toBeHidden();
      }

      const headerBox = await requireBox(banner(page));
      expect(headerBox.height).toBeCloseTo(expectedBarHeight, 0);

      const logoSvgBox = await requireBox(logoLink(page).locator("svg"));
      expect(logoSvgBox.height).toBeCloseTo(expectedLogoHeight, 0);

      await expect(themeButton(page)).toHaveCount(1);
      const themeBox = await requireBox(themeButton(page));
      expect(themeBox.width).toBeCloseTo(expectedButtonSize, 0);
      expect(themeBox.height).toBeCloseTo(expectedButtonSize, 0);

      const addBox = await requireBox(addLink(page));
      expect(addBox.height).toBeCloseTo(expectedButtonSize, 0);
      if (compact) {
        expect(addBox.width).toBeCloseTo(44, 0);
      }

      if (narrow) {
        const settingsBox = await requireBox(bannerSettings(page));
        expect(settingsBox.width).toBeCloseTo(expectedButtonSize, 0);
        expect(settingsBox.height).toBeCloseTo(expectedButtonSize, 0);
        expect(settingsBox.x - (themeBox.x + themeBox.width)).toBeCloseTo(expectedGap, 0);
      } else {
        expect(addBox.x - (themeBox.x + themeBox.width)).toBeCloseTo(expectedGap, 0);
      }
    }
  });

  await test.step("floating capsule adapts across wide, middle and phone widths without horizontal scroll", async () => {
    await page.goto("/calendar");

    for (const width of WIDTHS) {
      const height = width < 761 ? 812 : 900;
      await page.setViewportSize({ width, height });

      const expectedItems = width >= 961 ? WIDE_ITEMS : NARROW_ITEMS;
      const navLinks = capsule(page).getByRole("link");
      await expect(navLinks).toHaveCount(expectedItems.length);
      for (const name of expectedItems) {
        await expect(capsule(page).getByRole("link", { name, exact: true })).toBeVisible();
      }

      const navBox = await requireBox(capsule(page));
      const rightGap = width - (navBox.x + navBox.width);
      const bottomGap = height - (navBox.y + navBox.height);
      const centerDelta = Math.abs(navBox.x + navBox.width / 2 - width / 2);

      if (width >= 961) {
        expect(navBox.height).toBeCloseTo(56, 0);
        expect(bottomGap).toBeCloseTo(24, 0);
        expect(centerDelta).toBeLessThanOrEqual(1);
        expect(navBox.x).toBeGreaterThanOrEqual(16 - 0.5);
        expect(rightGap).toBeGreaterThanOrEqual(16 - 0.5);
        // The full capsule fits: nothing is clipped by its maximum width.
        const fits = await capsule(page).evaluate((nav) => nav.scrollWidth <= nav.clientWidth);
        expect(fits).toBe(true);
      } else if (width === 768) {
        expect(navBox.height).toBeCloseTo(56, 0);
        expect(bottomGap).toBeCloseTo(24, 0);
        expect(centerDelta).toBeLessThanOrEqual(1);
        expect(navBox.width).toBeGreaterThanOrEqual(400);
        expect(navBox.width).toBeLessThanOrEqual(560);
        await expect(bannerSettings(page)).toBeVisible();
      } else {
        expect(navBox.x).toBeCloseTo(16, 0);
        expect(rightGap).toBeCloseTo(16, 0);
        expect(navBox.height).toBeCloseTo(64, 0);
        for (const name of NARROW_ITEMS) {
          const itemBox = await requireBox(capsule(page).getByRole("link", { name, exact: true }));
          expect(itemBox.height).toBeCloseTo(52, 0);
        }
      }

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
    }

    for (const path of ["/", "/dashboard"]) {
      await page.goto(path);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const scrolls = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(scrolls, `${path} at ${width} px`).toBe(false);
      }
    }
  });

  await test.step("Overview points to /dashboard and the logo is current on / only", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(capsule(page).getByRole("link", { name: "Overview" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    await expect(logoLink(page)).toHaveAttribute("href", "/");
    await expect(logoLink(page)).toHaveAttribute("aria-current", "page");

    const response = await page.goto("/dashboard");
    expect(response?.status()).toBe(200);
    await expect(logoLink(page)).not.toHaveAttribute("aria-current", "page");
  });

  await test.step("current capsule item follows /dashboard, /planned/due, /planned/link and /", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto("/dashboard");
    await expect(capsule(page).getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    for (const path of ["/planned/due", "/planned/link"]) {
      await page.goto(path);
      await expect(capsule(page).getByRole("link", { name: "Calendar" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(capsule(page).getByRole("link", { name: "Planned" })).not.toHaveAttribute(
        "aria-current",
        "page",
      );
    }

    await page.goto("/");
    await expect(capsule(page).locator('a[aria-current="page"]')).toHaveCount(0);
  });

  await test.step("theme toggle follows system preference, toggles dark and light, and restores system", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().clearCookies({ name: "theme" });

    try {
      await page.emulateMedia({ colorScheme: "light" });
      await page.goto("/");

      await expect(themeButton(page)).toHaveCount(1);
      await expect(themeButton(page)).toHaveAttribute("aria-pressed", "false");
      await expect(themeButton(page)).toHaveAttribute("value", "dark");

      await page.emulateMedia({ colorScheme: "dark" });
      await expect(themeButton(page)).toHaveCount(1);
      await expect(themeButton(page)).toHaveAttribute("aria-pressed", "true");
      await expect(themeButton(page)).toHaveAttribute("value", "light");

      await page.emulateMedia({ colorScheme: "light" });
      await expect(themeButton(page)).toHaveAttribute("aria-pressed", "false");

      await themeButton(page).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect(themeButton(page)).toHaveCount(1);
      await expect(themeButton(page)).toHaveAttribute("aria-pressed", "true");

      await themeButton(page).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(themeButton(page)).toHaveCount(1);
      await expect(themeButton(page)).toHaveAttribute("aria-pressed", "false");
    } finally {
      // Clear only the theme preference cookie so the signed-in session stays intact.
      await page.context().clearCookies({ name: "theme" });
      await page.emulateMedia({ colorScheme: null });
    }
  });

  await test.step("capsule omits To pay and To categorize while /settings keeps To pay in More", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/settings");

    await expect(capsule(page).getByRole("link", { name: /To pay/i })).toHaveCount(0);
    await expect(capsule(page).getByRole("link", { name: /To categorize/i })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link", { name: /^To pay/ })).toBeVisible();
  });

  await test.step("page fade animates /calendar, stays still on / and /dashboard, and stops under reduced motion", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });

    try {
      await page.emulateMedia({ reducedMotion: "no-preference" });

      await page.goto("/calendar");
      expect((await pageFadeStyle(page)).animationName).toBe("motion-enter");

      await page.goto("/");
      expect((await pageFadeStyle(page)).animationName).toBe("none");

      await page.goto("/dashboard");
      expect((await pageFadeStyle(page)).animationName).toBe("none");

      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/calendar");
      expect((await pageFadeStyle(page)).animationDuration).toBe("0s");
    } finally {
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
  });

  await test.step("keyboard order places main before the capsule, keeps a 2px outline, clears the capsule at 375px and lifts toasts", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    const focusedOutline = () =>
      page.evaluate(() => getComputedStyle(document.activeElement!).outlineWidth);

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
    expect(await focusedOutline()).toBe("2px");

    await page.keyboard.press("Tab");
    await expect(logoLink(page)).toBeFocused();
    expect(await focusedOutline()).toBe("2px");

    await page.keyboard.press("Tab");
    await expect(amountsButton(page)).toBeFocused();
    expect(await focusedOutline()).toBe("2px");

    await page.keyboard.press("Tab");
    await expect(themeButton(page)).toBeFocused();
    expect(await focusedOutline()).toBe("2px");

    let sawMainFocus = false;
    let enteredCapsule = false;
    for (let step = 0; step < 60; step++) {
      await page.keyboard.press("Tab");
      const region = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el) return "other";
        if (el.closest('nav[aria-label="Main"]')) return "capsule";
        if (el.closest("main")) return "main";
        return "other";
      });
      if (region === "main") {
        sawMainFocus = true;
      } else if (region === "capsule") {
        enteredCapsule = true;
        break;
      }
    }
    expect(enteredCapsule).toBe(true);
    expect(sawMainFocus).toBe(true);
    expect(await focusedOutline()).toBe("2px");

    await page.setViewportSize({ width: 375, height: 812 });
    const lastCapsuleItem = capsule(page).getByRole("link").last();
    await lastCapsuleItem.focus();
    await expect(lastCapsuleItem).toBeFocused();

    // A page taller than the viewport, scrolled to its end: its last block stays above the capsule.
    await page.goto("/settings");
    const clearance = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const lastBlock = document.querySelector("main")!.lastElementChild!;
      const nav = document.querySelector('nav[aria-label="Main"]')!;
      const toast = document.querySelector("[data-toast-region]")!;
      return {
        scrollY: window.scrollY,
        contentBottom: lastBlock.getBoundingClientRect().bottom,
        capsuleTop: nav.getBoundingClientRect().top,
        toastBottom: Number.parseFloat(getComputedStyle(toast).bottom),
      };
    });
    expect(clearance.scrollY).toBeGreaterThan(0);
    expect(clearance.contentBottom).toBeLessThanOrEqual(clearance.capsuleTop);
    expect(clearance.toastBottom).toBeGreaterThanOrEqual(92);
  });
});
