import { expect, test, type Page } from "@playwright/test";

// Widths are compared to half a pixel: the browser lays text out on a 1/64 px grid.
const WIDTH_TOLERANCE_PX = 0.5;

test("the app text is Outfit, self-hosted, with a thousands separator and figures of fixed width", async ({
  page,
}) => {
  const requestedUrls: string[] = [];
  page.on("request", (request) => requestedUrls.push(request.url()));
  await page.goto("/setup");

  await test.step("Outfit 300 to 500 is loaded and applied to the body, with no external resource", async () => {
    const font = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        check300: document.fonts.check("300 16px Outfit"),
        check500: document.fonts.check("500 16px Outfit"),
        // A positive control: check() is also true when no face matches the family at all.
        faces: [...document.fonts].map((face) => ({ family: face.family, status: face.status })),
        bodyFamily: getComputedStyle(document.body).fontFamily,
        resourceUrls: performance.getEntriesByType("resource").map((entry) => entry.name),
      };
    });

    expect(font.check300).toBe(true);
    expect(font.check500).toBe(true);
    const outfitFaces = font.faces.filter((face) => /^"?outfit"?$/i.test(face.family));
    expect(outfitFaces.some((face) => face.status === "loaded")).toBe(true);
    expect(font.bodyFamily).toMatch(/^"?outfit\b/i);

    const origin = new URL(page.url()).origin;
    const foreignUrls = [...font.resourceUrls, ...requestedUrls].filter(
      (url) => new URL(url).origin !== origin,
    );
    expect(foreignUrls).toEqual([]);
  });

  await test.step("a narrow no-break space (U+202F) is as wide as a no-break space (U+00A0) at 40px, weight 300", async () => {
    const widths = await measureWidths(page, ["1\u202f296", "1\u00a0296"], "300");

    expect(Math.abs(widths[0]! - widths[1]!)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
  });

  await test.step("figures keep one width (tabular-nums inherited from the body)", async () => {
    const widths = await measureWidths(page, ["111", "888"], "300");

    expect(Math.abs(widths[0]! - widths[1]!)).toBeLessThanOrEqual(WIDTH_TOLERANCE_PX);
  });
});

/** Width of each text as laid out in a 40px span appended to the body, which gives it the body's typography. */
async function measureWidths(page: Page, texts: string[], weight: string): Promise<number[]> {
  return page.evaluate(
    async ({ texts, weight }) => {
      await document.fonts.ready;
      return texts.map((text) => {
        const span = document.createElement("span");
        span.style.fontSize = "40px";
        span.style.fontWeight = weight;
        span.style.whiteSpace = "pre";
        span.textContent = text;
        document.body.append(span);
        const { width } = span.getBoundingClientRect();
        span.remove();
        return width;
      });
    },
    { texts, weight },
  );
}
