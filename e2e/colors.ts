import type { Page } from "@playwright/test";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/**
 * Any CSS colour (oklch, lab, light-dark results) read back as sRGB: painted on a 1 x 1 canvas,
 * which parses every colour syntax the page can compute.
 */
export async function rgbaOf(page: Page, color: string) {
  return page.evaluate((value) => {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    context.canvas.width = 1;
    context.canvas.height = 1;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  }, color);
}

function luminance({ r, g, b }: Rgb) {
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** WCAG contrast ratio of two opaque colours. */
export function contrast(a: Rgb, b: Rgb) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** A design token as the colour the page computes from it: `light-dark()` and `oklch` resolved. */
export function tokenColor(page: Page, token: string) {
  return page.evaluate((name) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, token);
}
