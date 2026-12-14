import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PillLink } from "../../src/components/pill-link";
import { RoundLink } from "../../src/components/round-link";

describe("RoundLink (DESIGN.md section 25, card links)", () => {
  const markup = renderToStaticMarkup(
    createElement(RoundLink, { href: "/calendar", label: "Open the calendar" }),
  );

  it("is a link to its page, named by its label", () => {
    expect(markup).toMatch(/^<a [^>]*href="\/calendar"/);
    expect(markup).toContain('aria-label="Open the calendar"');
  });

  it("draws the 18 px arrow, hidden from assistive technology", () => {
    expect(markup).toMatch(/<svg[^>]*width="18"[^>]*aria-hidden="true"/);
  });

  it("takes the round link shape and the press", () => {
    expect(markup).toMatch(/class="_roundLink_\S* motion-press"/);
  });
});

describe("PillLink", () => {
  const markup = renderToStaticMarkup(
    createElement(PillLink, { href: "/calendar", children: "Voir le calendrier" }),
  );

  it("is a link with its words", () => {
    expect(markup).toMatch(/^<a [^>]*href="\/calendar"/);
    expect(markup).toContain(">Voir le calendrier</a>");
  });

  it("is a 44 px glass pill, padding 0 18 px, 15 px text-muted", () => {
    for (const token of [
      "glass",
      "min-h-11",
      "rounded-pill",
      "px-4.5",
      "text-body",
      "text-text-muted",
    ]) {
      expect(markup).toContain(token);
    }
  });

  it("hovers only on a precise pointer and presses", () => {
    expect(markup).toContain("hover-fine:bg-control-hover");
    expect(markup).toContain("motion-press");
    expect(markup).not.toMatch(/\shover:/);
  });
});
