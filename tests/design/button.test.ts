import { readFileSync } from "node:fs";
import path from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Button, type ButtonVariant } from "../../src/components/button";
import { buttonClass } from "../../src/components/button-class";
import { roundButtonClass, ROUND_LINK_CLASS } from "../../src/components/round-button";

function render(props: Partial<Parameters<typeof Button>[0]> = {}): string {
  return renderToStaticMarkup(createElement(Button, { type: "submit", ...props }, "Add"));
}

function source(file: string): string {
  return readFileSync(path.join(process.cwd(), file), "utf8");
}

/** The declarations of one rule of a stylesheet, from its selector to its closing brace. */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

describe("Button (DESIGN.md section 25)", () => {
  it.each<[ButtonVariant, string, string]>([
    [
      "primary",
      "bg-primary text-on-primary",
      "not-disabled:not-aria-disabled:hover-fine:bg-primary-hover",
    ],
    [
      "secondary",
      "bg-control text-text",
      "not-disabled:not-aria-disabled:hover-fine:bg-control-fill-hover",
    ],
    [
      "destructive",
      "bg-danger text-on-danger",
      "not-disabled:not-aria-disabled:hover-fine:bg-danger-hover",
    ],
    [
      "link",
      "underline decoration-1 underline-offset-4",
      "not-disabled:not-aria-disabled:hover-fine:decoration-2",
    ],
  ])("draws the %s variant and its hover", (variant, tone, hover) => {
    const markup = render({ variant });

    expect(markup).toContain(tone);
    expect(markup).toContain(hover);
  });

  it("is primary by default", () => {
    expect(render()).toContain("bg-primary");
  });

  it("is a 44 px pill, padding 0 20 px, 15 px at 500", () => {
    const markup = render();

    expect(markup).toContain("min-h-11");
    expect(markup).toContain("min-w-11");
    expect(markup).toContain("rounded-pill");
    expect(markup).toContain("px-5");
    expect(markup).toContain("text-body");
    expect(markup).toContain("font-medium");
  });

  it("puts its icon 8 px from the label", () => {
    expect(render()).toContain("gap-2");
  });

  it("is a link with a 44 px hit area and a regular weight", () => {
    const markup = render({ variant: "link" });

    expect(markup).toContain("min-h-11");
    expect(markup).toContain("font-regular");
    expect(markup).toContain("rounded-[4px]");
    expect(markup).not.toContain("font-medium");
    expect(markup).not.toContain("rounded-pill");
  });

  it("presses with the shared motion-press utility", () => {
    expect(render()).toContain("motion-press");
  });

  it("is transparent with a border-glass border when disabled, never opacity", () => {
    const markup = render({ disabled: true });

    expect(markup).toContain(" disabled");
    expect(markup).toContain("disabled:bg-transparent");
    expect(markup).toContain("disabled:border-border-glass");
    expect(markup).toContain("disabled:text-text-muted");
    expect(markup).toContain("border-transparent");
    expect(markup).not.toContain("opacity");
    expect(markup).not.toContain("surface-sunken");
  });

  it("hovers only on a precise pointer: no bare hover class", () => {
    for (const variant of ["primary", "secondary", "destructive", "link"] as const) {
      expect(buttonClass(variant)).not.toMatch(/(^|\s)(enabled:)?hover:/);
    }
  });

  it("shows the ongoing verb and aria-busy while pending, and stays enabled", () => {
    const markup = render({ pending: true, pendingLabel: "Adding…" });

    expect(markup).toContain("Adding…");
    expect(markup).not.toContain(">Add<");
    expect(markup).toContain('aria-busy="true"');
    expect(markup).not.toMatch(/ disabled[ =>]/);
  });

  it("keeps its label while pending when no ongoing verb is given", () => {
    expect(render({ pending: true })).toContain(">Add<");
  });

  it("is not busy when idle", () => {
    expect(render()).not.toContain("aria-busy");
  });

  it("keeps its classes in a module that server components can import", () => {
    expect(source("src/components/button-class.ts")).not.toContain('"use client"');
  });
});

describe("the press and the hover variant (globals.css)", () => {
  const css = source("src/app/globals.css");

  it("hovers only under (hover: hover) and (pointer: fine)", () => {
    expect(css).toMatch(
      /@custom-variant hover-fine \{\s*@media \(hover: hover\) and \(pointer: fine\) \{\s*&:hover \{\s*@slot;/,
    );
  });

  it("scales to 0.97 in the state duration, and never under reduced motion", () => {
    const press = css.slice(css.indexOf("@utility motion-press"));

    expect(press).toMatch(
      /^@utility motion-press \{\s*transition: transform var\(--motion-duration-state\) var\(--motion-ease-enter\);\s*@media \(prefers-reduced-motion: no-preference\) \{\s*&:active:not\(:disabled, :has\(:disabled\), \[aria-disabled="true"\]\) \{\s*transform: scale\(0\.97\);/,
    );
  });
});

describe("round buttons and the round link (round-button.module.css)", () => {
  const css = source("src/components/round-button.module.css");

  it("gives the plain kind and its negative tone their classes", () => {
    expect(roundButtonClass("plain")).toMatch(/_round_\S* _plain_\S* motion-press$/);
    expect(roundButtonClass("plain", "negative")).toMatch(/_negative_/);
    expect(roundButtonClass("plain")).not.toMatch(/_negative_|glass/);
  });

  it("keeps the glass kind at 48 px, 44 px under 761 px", () => {
    expect(roundButtonClass("glass")).toMatch(/_glass_\S* motion-press glass$/);
    expect(rule(css, ".round")).toContain("inline-size: var(--round-button)");
    expect(css).toMatch(
      /@container frame \(width < 761px\) \{\s*\.round \{\s*inline-size: var\(--target-min\);/,
    );
  });

  it("draws plain as a transparent 44 px circle in text-muted", () => {
    const plain = rule(css, ".plain");

    expect(plain).toContain("inline-size: var(--target-min)");
    expect(plain).toContain("block-size: var(--target-min)");
    expect(plain).toContain("background: transparent");
    expect(plain).toContain("color: var(--color-text-muted)");
    expect(rule(css, ".plain.negative")).toContain("color: var(--color-negative)");
  });

  it("hovers plain in control-hover and text, keeping the negative tone", () => {
    const hover = css.slice(css.indexOf("@media (hover: hover) and (pointer: fine)"));

    expect(hover).toMatch(
      /\.plain:hover,\s*\.roundLink:hover \{\s*background: var\(--color-control-hover\);\s*color: var\(--color-text\);/,
    );
    expect(rule(hover, ".plain.negative:hover")).toContain("color: var(--color-negative)");
  });

  it("draws the round link at 36 px with a border-glass border and a 44 px hit area", () => {
    const link = rule(css, ".roundLink");

    expect(ROUND_LINK_CLASS).toMatch(/_roundLink_\S* motion-press/);
    expect(link).toContain("inline-size: 36px");
    expect(link).toContain("border: 1px solid var(--color-border-glass)");
    // 36 px seen, 34 px inside the border, plus 5 px on each side: 44 px.
    expect(css).toMatch(/&::before \{\s*content: "";\s*position: absolute;\s*inset: -5px;/);
    expect(css).toMatch(
      /@container frame \(width < 761px\) \{\s*\.roundLink \{\s*inline-size: var\(--target-min\);/,
    );
  });

  it("draws no shadow", () => {
    expect(css).not.toContain("box-shadow");
  });
});
