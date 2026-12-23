import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const TOKENS_CSS = readFileSync("src/app/tokens.css", "utf8");

// The values of DESIGN.md sections 22 and 25, copied from issue #312: tokens.css must carry them exactly.
const DARK = {
  "color-bg": "oklch(0.145 0.002 286)",
  "color-surface": "oklch(0.213 0.008 264)",
  "color-surface-glass": "oklch(0.213 0.008 264 / 40%)",
  "color-surface-capsule": "oklch(0.213 0.008 264 / 70%)",
  "color-surface-float": "oklch(0.25 0.009 264)",
  "color-control": "oklch(0.255 0.009 264)",
  "color-control-hover": "oklch(0.28 0.01 264)",
  "color-control-fill-hover": "oklch(0.29 0.01 264)",
  "color-glass-hover": "oklch(0.25 0.01 264 / 65%)",
  "color-divider": "oklch(1 0 0 / 7%)",
  "color-border-glass": "oklch(1 0 0 / 12%)",
  "color-border-control": "oklch(0.56 0.016 277)",
  "color-text": "oklch(0.854 0.012 286)",
  "color-text-muted": "oklch(0.64 0.02 277)",
  "color-text-dim": "oklch(0.6 0.014 269)",
  "color-primary": "oklch(0.854 0.012 286)",
  "color-primary-hover": "oklch(0.9 0.012 286)",
  "color-on-primary": "oklch(0.145 0.002 286)",
  "color-positive": "oklch(0.8 0.11 158)",
  "color-negative": "oklch(0.72 0.14 20)",
  "color-warning": "oklch(0.84 0.11 82)",
  "color-danger-hover": "oklch(0.77 0.13 20)",
  "color-on-danger": "oklch(0.145 0.002 286)",
  "color-backdrop": "oklch(0.145 0.002 286 / 72%)",
  "color-focus": "#9ac6f8",
  "color-selection": "#9ac6f8",
  "color-on-selection": "oklch(0.145 0.002 286)",
  "chart-savings": "#f1b28d",
  "chart-checking": "#6eb1f8",
  "mist-sky": "#6eb1f8",
  "mist-aqua": "#bbebf6",
  "mist-rose": "#f2cee1",
  "mist-peach": "#f1b28d",
  "mist-opacity": "0.8",
  "mist-mobile-opacity": "0.45",
  "color-cat-peach": "#f1b28d",
  "color-cat-blue": "#9ac6f8",
  "color-cat-aqua": "#bbebf6",
  "color-cat-rose": "#f2cee1",
  "color-cat-sand": "#f9e1cf",
  "color-cat-sky": "#6eb1f8",
};

const LIGHT = {
  "color-bg": "oklch(0.962 0.004 286)",
  "color-surface": "oklch(0.993 0.002 286)",
  "color-surface-glass": "oklch(0.993 0.002 286 / 55%)",
  "color-surface-capsule": "oklch(0.993 0.002 286 / 55%)",
  "color-surface-float": "oklch(0.993 0.002 286)",
  "color-control": "oklch(0.93 0.004 286)",
  "color-control-hover": "oklch(0.255 0.012 286 / 6%)",
  "color-control-fill-hover": "oklch(0.9 0.005 286)",
  "color-glass-hover": "oklch(0.993 0.002 286 / 80%)",
  "color-divider": "oklch(0.255 0.012 286 / 9%)",
  "color-border-glass": "oklch(0.255 0.012 286 / 15%)",
  "color-border-control": "oklch(0.58 0.014 277)",
  "color-text": "oklch(0.255 0.012 286)",
  "color-text-muted": "oklch(0.48 0.018 277)",
  "color-text-dim": "oklch(0.6 0.014 269)",
  "color-primary": "oklch(0.255 0.012 286)",
  "color-primary-hover": "oklch(0.34 0.012 286)",
  "color-on-primary": "oklch(0.985 0.003 286)",
  "color-positive": "oklch(0.5 0.11 155)",
  "color-negative": "oklch(0.52 0.17 27)",
  "color-warning": "oklch(0.5 0.1 70)",
  "color-danger-hover": "oklch(0.46 0.17 27)",
  "color-on-danger": "oklch(0.985 0.003 286)",
  "color-backdrop": "oklch(0.255 0.012 286 / 32%)",
  "color-focus": "oklch(0.54 0.16 251)",
  "color-selection": "oklch(0.86 0.06 251)",
  "color-on-selection": "oklch(0.255 0.012 286)",
  "chart-savings": "oklch(0.6 0.13 52)",
  "chart-checking": "oklch(0.55 0.16 251)",
  "mist-sky": "oklch(0.72 0.13 251)",
  "mist-aqua": "oklch(0.84 0.08 213)",
  "mist-rose": "oklch(0.82 0.08 345)",
  "mist-peach": "oklch(0.8 0.11 52)",
  "mist-opacity": "0.75",
  "mist-mobile-opacity": "0.6",
  "color-cat-peach": "oklch(0.6 0.13 52)",
  "color-cat-blue": "oklch(0.6 0.11 240)",
  "color-cat-aqua": "oklch(0.6 0.1 213)",
  "color-cat-rose": "oklch(0.6 0.14 345)",
  "color-cat-sand": "oklch(0.6 0.1 75)",
  "color-cat-sky": "oklch(0.55 0.16 251)",
};

// Theme-independent tokens, declared once on :root.
const SHARED = {
  "color-cat-neutral": "var(--color-text-dim)",
  "color-danger": "var(--color-negative)",
  "color-on-positive": "var(--color-on-danger)",
  "logo-ink": "var(--color-text)",
  "radius-control": "16px",
  "radius-card": "28px",
  "radius-card-compact": "24px",
  "radius-capsule": "16px",
  "radius-pill": "999px",
};

// The declarations of the first rule that opens with `selector {`, up to its closing brace.
function blockOf(selector: string): Map<string, string> {
  const start = TOKENS_CSS.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`No ${selector} block in tokens.css`);
  const body = TOKENS_CSS.slice(start, TOKENS_CSS.indexOf("\n}", start));
  return new Map(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
      name ?? "",
      (value ?? "").trim(),
    ]),
  );
}

const LIGHT_DARK = /^light-dark\((.+), ((?:oklch\([^)]*\)|#[0-9a-f]+))\)$/;

// The value a theme gets: a token is written once with light-dark(light, dark), or with one value
// for both, and the dark blocks may override it. Each dark selector must also set color-scheme.
function themeValues(theme: "light" | "dark", names: string[]): Record<string, string | undefined> {
  const root = blockOf(":root");
  const overrides = theme === "dark" ? DARK_SELECTORS.map(blockOf) : [];
  return Object.fromEntries(
    names.map((name) => {
      const override = overrides.map((block) => block.get(name));
      if (override[0] !== undefined) {
        return [name, override.every((value) => value === override[0]) ? override[0] : "differs"];
      }
      const value = root.get(name);
      const pair = value === undefined ? null : LIGHT_DARK.exec(value);
      return [name, pair ? pair[theme === "light" ? 1 : 2] : value];
    }),
  );
}

const DARK_SELECTORS = [
  '@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"])',
  ':root[data-theme="dark"]',
];

describe("Brume tokens", () => {
  it("gives every light token its Brume value", () => {
    expect(themeValues("light", Object.keys(LIGHT))).toEqual(LIGHT);
  });

  it("gives every dark token its Brume value, under both dark selectors", () => {
    expect(themeValues("dark", Object.keys(DARK))).toEqual(DARK);
  });

  it("switches the color-scheme that light-dark() reads in the three theme blocks", () => {
    expect(TOKENS_CSS).toMatch(/:root \{[\s\S]*?color-scheme: light;/);
    for (const selector of DARK_SELECTORS) {
      expect(TOKENS_CSS.slice(TOKENS_CSS.indexOf(selector))).toMatch(/^[^}]*color-scheme: dark;/);
    }
  });

  it("declares the theme-independent tokens on :root", () => {
    const block = blockOf(":root");

    expect(Object.fromEntries(Object.keys(SHARED).map((name) => [name, block.get(name)]))).toEqual(
      SHARED,
    );
  });
});
