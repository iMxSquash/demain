import { expect, test, type Page } from "@playwright/test";

import { seriousViolations } from "./axe";
import { tokenColor } from "./colors";
import { addAccount, openSettled } from "./forms";
import { expectNoHorizontalScroll, near, requireBox } from "./layout";
import { ownerState } from "./owner";

// The add-transaction flow of DESIGN.md section 27: a route, `/transactions/new`, that the top bar
// opens in a dialog over the current page.
const OPENING_DATE = "2020-01-01";
const SCHEMES = ["light", "dark"] as const;

const topBarAdd = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Add transaction" });
const flow = (page: Page) => page.getByRole("dialog", { name: "New transaction" });

async function openFlow(page: Page) {
  await topBarAdd(page).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/transactions\/new$/);
  await expect(flow(page)).toBeVisible();
  await expect(flow(page).getByRole("textbox", { name: "Amount" })).toBeVisible();
}

async function expectClosedOn(page: Page, path: string) {
  await expect(flow(page)).toHaveCount(0);
  await expect(page).toHaveURL((url) => url.pathname === path);
  await expect(topBarAdd(page)).toBeFocused();
}

/** The flow on a phone or a narrow dialog: Next to go on, the heading of the new step takes the focus. */
async function next(page: Page, heading: string) {
  await flow(page).getByRole("button", { name: "Next" }).click();
  await expect(flow(page).getByRole("heading", { name: heading })).toBeFocused();
}

let tag = "";
let current = "";
let savings = "";
let other = "";

test.beforeAll(async ({ browser }) => {
  tag = Date.now().toString(36).slice(-5);
  current = `Cur ${tag}`;
  savings = `Sav ${tag}`;
  other = `Oth ${tag}`;
  const page = await browser.newPage({ storageState: ownerState() });
  await page.goto("/accounts");
  await addAccount(page, { name: current, openingDate: OPENING_DATE, openingBalance: "1000" });
  // Full at its ceiling: a transfer to it opens the surplus step.
  await addAccount(page, {
    name: savings,
    openingDate: OPENING_DATE,
    openingBalance: "10",
    depositCeiling: "10",
  });
  await addAccount(page, { name: other, openingDate: OPENING_DATE, openingBalance: "0" });
  await page.close();
});

// Other specs count every row of the list: the rows saved here go away after the run.
test.afterAll(async ({ browser }) => {
  const page = await browser.newPage({ storageState: ownerState() });
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSettled(page, "/transactions");
  const ours = page.getByRole("row").filter({ hasText: tag });
  while ((await ours.count()) > 0) {
    const before = await ours.count();
    await ours
      .first()
      .getByRole("button", { name: /^Delete/ })
      .click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(ours).not.toHaveCount(before);
  }
  await page.close();
});

test("the top bar opens the flow over the page, which stays as it was", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 700 });

  for (const path of ["/accounts", "/transactions", "/categories"]) {
    await test.step(`from ${path}: a dialog over the page, closed by Escape`, async () => {
      await page.goto(path);
      await expect(topBarAdd(page)).toHaveAttribute("href", "/transactions/new");
      // The top bar scrolls with the page: a few pixels keep its button in view, so focusing it
      // does not scroll the page back up before the flow opens.
      await page.evaluate(() => window.scrollTo(0, 8));
      await topBarAdd(page).focus();
      const scroll = await page.evaluate(() => window.scrollY);
      const heading = await page.getByRole("heading", { level: 1 }).textContent();

      await openFlow(page);
      // Wide: the focus starts at the amount; the page under the dialog is still there.
      await expect(flow(page).getByRole("textbox", { name: "Amount" })).toBeFocused();
      await expect(page.locator("h1")).toHaveText(heading ?? "");
      expect(await page.evaluate(() => window.scrollY)).toBe(scroll);

      await page.keyboard.press("Escape");
      await expectClosedOn(page, path);
      expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
    });
  }

  await test.step("the Close button and Back close it too, the focus back on the top bar", async () => {
    await page.goto("/accounts");
    await openFlow(page);
    await flow(page).getByRole("button", { name: "Close" }).click();
    await expectClosedOn(page, "/accounts");

    await openFlow(page);
    await page.goBack();
    await expectClosedOn(page, "/accounts");
  });

  await test.step("over a page that left /transactions/new, the dialog keeps its own ids", async () => {
    // Next.js keeps the page it leaves hidden in the document, with its copy of the form.
    await page.goto("/transactions/new");
    await page.getByRole("navigation").getByRole("link", { name: "Accounts" }).click();
    await expect(page).toHaveURL(/\/accounts$/);
    await openFlow(page);
    await expect(flow(page).getByRole("textbox", { name: "Amount" })).toBeFocused();
    await expect(flow(page).getByRole("textbox", { name: "What was it?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expectClosedOn(page, "/accounts");
  });

  await test.step("each opening starts a fresh form", async () => {
    await openFlow(page);
    await flow(page).getByRole("textbox", { name: "Amount" }).fill("12");
    await page.keyboard.press("Escape");
    await expectClosedOn(page, "/accounts");
    await openFlow(page);
    await expect(flow(page).getByRole("textbox", { name: "Amount" })).toHaveValue("");
  });
});

test("/transactions has no add form under the list any more", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/transactions");
  await expect(page.getByRole("heading", { name: "All transactions" })).toBeVisible();
  await expect(page.locator("#new-heading")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("textbox", { name: "Amount" })).toHaveCount(0);
  // The empty list keeps its secondary button, which opens the flow.
  const empty = page.getByRole("main").getByRole("link", { name: "Add a transaction" });
  if ((await empty.count()) > 0) await expect(empty).toHaveAttribute("href", "/transactions/new");
});

test("without JavaScript /transactions/new is a page whose form posts", async ({ browser }) => {
  const context = await browser.newContext({
    storageState: ownerState(),
    javaScriptEnabled: false,
  });
  const page = await context.newPage();
  const label = `No script ${tag}`;
  try {
    await page.goto("/transactions/new");
    await expect(page.getByRole("heading", { level: 1, name: "New transaction" })).toBeVisible();
    const form = page
      .locator("form")
      .filter({ has: page.getByRole("textbox", { name: "Amount" }) });
    await form.getByRole("textbox", { name: "Amount" }).fill("3.20");
    await form.getByRole("textbox", { name: "What was it?" }).fill(label);
    await form.getByRole("group", { name: "Account" }).getByText(current).click();
    await form.getByRole("button", { name: /^Add expense/ }).click();
    await page.waitForLoadState("load");
  } finally {
    await context.close();
  }
  const signedIn = await browser.newPage({ storageState: ownerState() });
  await signedIn.setViewportSize({ width: 1440, height: 900 });
  await signedIn.goto("/transactions");
  await expect(signedIn.getByRole("row").filter({ hasText: label })).toBeVisible();
  await signedIn.close();
});

test("the dialog is a sheet, a centred dialog, then the wide layout", async ({ page }) => {
  test.setTimeout(120_000);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [375, 768, 1024, 1440]) {
      await test.step(`${width} px, ${scheme}`, async () => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/accounts");
        await openFlow(page);
        const dialog = flow(page);
        const box = await requireBox(dialog);
        const style = await dialog.evaluate((node) => {
          const css = getComputedStyle(node);
          const body = node.querySelector("form")?.closest("div.\\@container")?.parentElement;
          const bodyCss = body ? getComputedStyle(body) : css;
          return {
            radius: css.borderTopLeftRadius,
            padding: bodyCss.paddingLeft,
            maxHeight: css.maxHeight,
            background: css.backgroundColor,
          };
        });
        const close = await requireBox(dialog.getByRole("button", { name: "Close" }));
        near(close.width, 44, `${width}: close button`);
        await expect(dialog.getByRole("button", { name: "Close" })).toHaveAttribute(
          "data-tip",
          "Close",
        );
        expect(style.background).toBe(await tokenColor(page, "--color-surface"));

        if (width < 761) {
          near(box.width, width, `${width}: sheet width`);
          near(box.height, 800, `${width}: sheet height`);
          expect(style.radius).toBe("0px");
          const head = await requireBox(
            dialog.getByRole("heading", { name: "New transaction" }).locator(".."),
          );
          near(head.height, 64, `${width}: header`);
        } else if (width < 888) {
          near(box.width, Math.min(480, width - 64), `${width}: dialog width`);
          expect(style.radius).toBe("28px");
          expect(style.padding).toBe("28px");
        } else {
          near(box.width, Math.min(920, width - 64), `${width}: dialog width`);
          expect(style.padding).toBe("32px");
          expect(box.height).toBeLessThanOrEqual(800 - 48 + 1);
        }
        // Three steps under 888 px, every section in view from there.
        await expect(dialog.getByText("Step 1 of 3")).toBeVisible({ visible: width < 888 });
        await expectNoHorizontalScroll(page, width);
        // After the entrance: a fading dialog reads as low contrast.
        await page.waitForFunction(() =>
          document
            .querySelector("dialog[open]")
            ?.getAnimations({ subtree: true })
            .every((animation) => animation.playState !== "running"),
        );
        expect(await seriousViolations(page), `${width} ${scheme}`).toEqual([]);
      });
    }
  }
});

test("adds an expense by keyboard on a phone, with an error on each step", async ({ page }) => {
  test.setTimeout(120_000);
  const label = `Phone expense ${tag}`;
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/categories");
  await openFlow(page);
  const dialog = flow(page);
  await expect(dialog.getByRole("heading", { name: "How much?" })).toBeFocused();

  await test.step("Next without an amount marks the display and says why", async () => {
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByText("Error: Enter an amount above zero.")).toBeVisible();
    const amount = dialog.getByRole("textbox", { name: "Amount" });
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    const rule = await amount.evaluate((input) => {
      const group = input.closest("div.grid")!;
      const css = getComputedStyle(group);
      return [css.borderBottomWidth, css.borderBottomColor];
    });
    expect(rule).toEqual(["2px", await tokenColor(page, "--color-negative")]);
  });

  await test.step("the keypad types 12,50 as on a calculator, the display is uncoloured", async () => {
    const keypad = dialog.getByRole("group", { name: "Amount keypad" });
    for (const key of ["1", "2"])
      await keypad.getByRole("button", { name: key, exact: true }).click();
    await keypad.getByRole("button", { name: "Decimal separator" }).click();
    for (const key of ["5", "0"])
      await keypad.getByRole("button", { name: key, exact: true }).click();
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("12.50");
    await expect(dialog.getByText("Error: Enter an amount above zero.")).toHaveCount(0);
    const key = await requireBox(keypad.getByRole("button", { name: "1", exact: true }));
    near(key.height, 52, "keypad key");
    await expect(dialog.getByText("\u2212", { exact: true })).not.toHaveCSS(
      "color",
      await tokenColor(page, "--color-negative"),
    );
  });

  await test.step("step 2: Next without a label says it, then the label goes on", async () => {
    await next(page, "What for?");
    await expect(dialog.getByText("Step 2 of 3")).toBeVisible();
    await dialog.getByRole("button", { name: "Next" }).click();
    await expect(dialog.getByText("Error: The label is required")).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "What was it?" })).toBeFocused();
    await page.keyboard.type(label);
    await next(page, "Check and save");
  });

  await test.step("step 3: the recap, the primary action never under the capsule", async () => {
    await expect(dialog.getByText("Step 3 of 3")).toBeVisible();
    const save = dialog.getByRole("button", { name: /^Add expense of/ });
    await save.scrollIntoViewIfNeeded();
    const box = await requireBox(save);
    near(box.height, 52, "save button");
    const hit = await save.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      return (
        document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === button
      );
    });
    expect(hit).toBe(true);
    await expectNoHorizontalScroll(page, 375);
    expect(await seriousViolations(page)).toEqual([]);
  });

  await test.step("the save closes the flow, the toast says it, the focus is on the top bar", async () => {
    await dialog.getByRole("button", { name: /^Add expense of/ }).click();
    await expectClosedOn(page, "/categories");
    await expect(page.getByText("Transaction recorded.")).toBeVisible();
  });

  await test.step("opened again after a save, the flow stays open on a fresh form and saves", async () => {
    await openFlow(page);
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("");
    await page.waitForTimeout(500);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("3");
    await next(page, "What for?");
    await dialog.getByRole("textbox", { name: "What was it?" }).fill(`${label} again`);
    await next(page, "Check and save");
    await dialog.getByRole("button", { name: /^Add expense of/ }).click();
    await expectClosedOn(page, "/categories");
  });
});

test("pressed again as soon as a save closes the flow, the top bar button opens it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/categories");
  await openFlow(page);
  const dialog = flow(page);
  await dialog.getByRole("textbox", { name: "Amount" }).fill("4");
  await dialog.getByRole("textbox", { name: "What was it?" }).fill(`Reopened ${tag}`);
  await dialog.getByRole("group", { name: "Account" }).getByText(current).click();
  // Pressed from the page, just after the focus is back: a key sent by the test mostly comes too
  // late, once React has updated the flow that Next.js keeps hidden.
  await topBarAdd(page).evaluate((link: HTMLAnchorElement) => {
    const pressAgain = () => {
      link.dataset.pressedAgain = "";
      link.click();
    };
    link.addEventListener("focus", () => setTimeout(pressAgain), { once: true });
  });
  await dialog.getByRole("button", { name: /^Add expense of/ }).click();

  await expect(topBarAdd(page)).toHaveAttribute("data-pressed-again", "");
  await expect(dialog.getByRole("textbox", { name: "Amount" })).toBeFocused();
  await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("");
  await page.waitForTimeout(500);
  await expect(dialog).toBeVisible();

  await dialog.getByRole("textbox", { name: "Amount" }).fill("5");
  await dialog.getByRole("textbox", { name: "What was it?" }).fill(`Reopened again ${tag}`);
  await dialog.getByRole("button", { name: /^Add expense of/ }).click();
  await expectClosedOn(page, "/categories");
});

test("adds an income in the wide layout, green with its +", async ({ page }) => {
  const label = `Wide income ${tag}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/dashboard");
  await openFlow(page);
  const dialog = flow(page);
  await dialog.getByRole("group", { name: "Type" }).getByText("Income").click();
  await dialog.getByRole("textbox", { name: "Amount" }).fill("20");
  const positive = await tokenColor(page, "--color-positive");
  await expect(dialog.getByText("+", { exact: true })).toHaveCSS("color", positive);
  await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveCSS("color", positive);
  await dialog.getByRole("textbox", { name: "What was it?" }).fill(label);
  await dialog.getByRole("group", { name: "Account" }).getByText(current).click();
  await dialog.getByRole("button", { name: /^Add income of/ }).click();
  await expectClosedOn(page, "/dashboard");
});

test("a transfer to a full account opens the surplus step", async ({ page }) => {
  const label = `Overflow ${tag}`;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/transactions");
  await openFlow(page);
  const dialog = flow(page);
  await dialog.getByRole("group", { name: "Type" }).getByText("Move").click();
  await expect(dialog.getByRole("img", { name: "Internal transfer" })).toBeVisible();
  await dialog.getByRole("textbox", { name: "Amount" }).fill("50");
  await dialog.getByRole("textbox", { name: "What was it?" }).fill(label);
  await dialog.getByRole("group", { name: "From" }).getByText(current).click();
  await dialog
    .getByRole("group", { name: "To, the account that receives" })
    .getByText(savings)
    .click();
  await dialog.getByRole("button", { name: /^Move/ }).click();

  await expect(dialog.getByRole("heading", { name: "Above the ceiling" })).toBeFocused();
  await expect(dialog.getByText(/^Warning:/)).toBeVisible();
  await dialog.getByText(`Send to ${other}`, { exact: true }).click();
  await dialog.getByRole("button", { name: new RegExp(`the rest to ${other}$`) }).click();
  await expectClosedOn(page, "/transactions");
  await expect(page.getByText("Transfer recorded.")).toBeVisible();
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`a new category made in the flow is chosen and takes the focus, with no toast (${reducedMotion})`, async ({
    page,
  }) => {
    const name = `Cat ${reducedMotion.slice(0, 2)} ${tag}`;
    await page.setViewportSize({ width: 1440, height: 900 });
    // Under reduced motion the dialog closes before the refreshed list brings the new tile.
    await page.emulateMedia({ reducedMotion });
    await page.goto("/accounts");
    await openFlow(page);
    const dialog = flow(page);
    const tile = dialog.getByRole("button", { name: "New category" });

    await tile.focus();
    await page.keyboard.press("Enter");
    const modal = page.getByRole("dialog", { name: "New category" });
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "Cancel" }).click();
    await expect(modal).toHaveCount(0);
    await expect(tile).toBeFocused();

    await page.keyboard.press("Enter");
    await modal.getByRole("textbox", { name: "Name" }).fill(name);
    await modal.getByRole("button", { name: "Add category" }).click();
    await expect(modal).toHaveCount(0);
    const radio = dialog.getByRole("radio", { name });
    await expect(radio).toBeChecked();
    await expect(radio).toBeFocused();
    await expect(page.getByText("Category created.")).toHaveCount(0);
    await expect(flow(page)).toBeVisible();
  });
}

test("motion: one curve, and under reduced motion the step only fades", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await test.step(`${reducedMotion}`, async () => {
      await page.emulateMedia({ reducedMotion });
      await page.goto("/accounts");
      await openFlow(page);
      const dialog = flow(page);
      await dialog.getByRole("textbox", { name: "Amount" }).fill("5");
      const entering = await page.evaluate(
        () =>
          new Promise<{ opacity: number; transform: string }>((resolve) => {
            const next = [...document.querySelectorAll("dialog button")].find(
              (button) => button.textContent === "Next",
            ) as HTMLButtonElement;
            next.click();
            setTimeout(() => {
              const heading = [...document.querySelectorAll("dialog h3")].find(
                (node) => node.textContent === "What for?",
              )!;
              const panel = heading.parentElement!;
              const css = getComputedStyle(panel);
              resolve({ opacity: Number(css.opacity), transform: css.transform });
            }, 40);
          }),
      );
      expect(entering.opacity).toBeLessThan(1);
      if (reducedMotion === "reduce")
        expect(["none", "matrix(1, 0, 0, 1, 0, 0)"]).toContain(entering.transform);
      else expect(entering.transform).not.toBe("none");

      const pill = await dialog
        .locator(".segmented")
        .evaluate((node) => getComputedStyle(node, "::before").transitionDuration);
      expect(pill).toBe(reducedMotion === "reduce" ? "0s" : "0.2s");
      await page.keyboard.press("Escape");
    });
  }
});

test("Hide amounts blurs the recap, not the amount field", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Hide amounts" }).click();
  await expect(page.getByRole("button", { name: "Show amounts" })).toBeVisible();
  try {
    await openFlow(page);
    const dialog = flow(page);
    await dialog.getByRole("textbox", { name: "Amount" }).fill("7");
    await next(page, "What for?");
    await dialog.getByRole("textbox", { name: "What was it?" }).fill(`Hidden ${tag}`);
    await next(page, "Check and save");
    await expect(dialog.locator("[data-amount]").first()).toHaveCSS("filter", "blur(7px)");
    await expect(dialog.locator('input[name="amount"]')).not.toHaveCSS("filter", "blur(7px)");
  } finally {
    if ((await flow(page).count()) > 0) await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Show amounts" }).click();
  }
});
