// The navigation capsule floats over the page: a primary button scrolled under it is the worst
// ground its labels can get (WCAG 1.4.3).
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { contrast, type Rgb } from "../../e2e/colors";
import { tokenRgb } from "./token-rgb";

const CAPSULE =
  /--color-surface-capsule: light-dark\(oklch\([^/]+\/ (\d+)%\), oklch\([^/]+\/ (\d+)%/;
const alphas = CAPSULE.exec(readFileSync("src/app/tokens.css", "utf8"))!;

describe.each([
  ["light", Number(alphas[1]) / 100],
  ["dark", Number(alphas[2]) / 100],
] as const)("navigation capsule, %s theme", (theme, alpha) => {
  it("keeps its labels at 4.5:1 with a primary button under it", () => {
    const glass = tokenRgb("color-surface-capsule", theme);
    const under = tokenRgb("color-primary", theme);
    const mix = (channel: keyof Rgb) => alpha * glass[channel] + (1 - alpha) * under[channel];

    const ground = { r: mix("r"), g: mix("g"), b: mix("b") };

    expect(contrast(tokenRgb("color-text", theme), ground)).toBeGreaterThanOrEqual(4.5);
  });
});
