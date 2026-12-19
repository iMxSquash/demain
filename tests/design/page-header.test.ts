import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BackLink } from "../../src/components/back-link";
import { Page } from "../../src/components/page";
import { PageHeader } from "../../src/components/page-header";
import { PageSection } from "../../src/components/page-section";

const countOf = (markup: string, part: string) => markup.split(part).length - 1;

describe("Page (DESIGN.md section 25, inner page template)", () => {
  it.each([
    ["narrow", "max-w-[704px]"],
    [undefined, "max-w-[1024px]"],
    ["wide", "max-w-[1440px]"],
  ] as const)("width %s: its content width plus the two 32 px edges", (width, expected) => {
    const markup = renderToStaticMarkup(Page({ width, children: "Content" }));

    expect(countOf(markup, "<main")).toBe(1);
    expect(markup).toContain(expected);
    expect(markup).toContain("px-8");
    expect(markup).toContain("max-[761px]:px-4");
  });

  it("puts 24 px between its cards, 16 px under 761 px", () => {
    const markup = renderToStaticMarkup(Page({ children: "Content" }));

    expect(markup).toContain("gap-6");
    expect(markup).toContain("max-[761px]:gap-4");
  });
});

describe("PageHeader", () => {
  it("renders one h1 in heading at weight 300, 28/32 px under 761 px, and keeps its id", () => {
    const markup = renderToStaticMarkup(PageHeader({ id: "accounts-title", title: "Accounts" }));

    expect(countOf(markup, "<h1")).toBe(1);
    expect(markup).toMatch(/<h1 id="accounts-title"[^>]*>Accounts<\/h1>/);
    for (const token of ["text-heading", "font-light", "max-[761px]:text-[1.75rem]/8"]) {
      expect(markup).toContain(token);
    }
  });

  it("draws the back link above the title, and nothing in its place without one", () => {
    const back = BackLink({ href: "/accounts", children: "Back to accounts" });
    const markup = renderToStaticMarkup(PageHeader({ title: "Edit", back }));

    expect(markup.indexOf('href="/accounts"')).toBeGreaterThan(-1);
    expect(markup.indexOf('href="/accounts"')).toBeLessThan(markup.indexOf("<h1"));
    expect(renderToStaticMarkup(PageHeader({ title: "Edit" }))).not.toContain("<a ");
  });

  it("puts the actions after the title and the children under the row", () => {
    const markup = renderToStaticMarkup(
      PageHeader({
        title: "Accounts",
        actions: createElement("button", null, "Add"),
        children: createElement("p", null, "Intro"),
      }),
    );

    expect(markup).toMatch(/<h1.*<button>Add<\/button>.*<p>Intro<\/p>/);
  });
});

describe("BackLink", () => {
  it("is a 44 px link in 15 px text-muted with a hidden 20 px arrow", () => {
    const markup = renderToStaticMarkup(BackLink({ href: "/", children: "Back to home" }));

    expect(markup).toMatch(/^<a [^>]*href="\/"/);
    for (const token of ["min-h-11", "text-body", "text-text-muted"]) {
      expect(markup).toContain(token);
    }
    expect(markup).toMatch(/<svg[^>]*width="20"[^>]*aria-hidden="true"/);
    expect(markup).toMatch(/<\/svg>Back to home<\/a>$/);
  });
});

describe("PageSection", () => {
  const section = { id: "list-heading", heading: "Active accounts", children: "Rows" };

  it("is named by its h2, in title at the regular weight", () => {
    const markup = renderToStaticMarkup(PageSection(section));

    expect(markup).toContain('aria-labelledby="list-heading"');
    expect(markup).toContain('<h2 id="list-heading" class="text-title">Active accounts</h2>');
  });

  it("is a surface card only when asked, until each page moves to the template", () => {
    const card = renderToStaticMarkup(PageSection({ ...section, card: true }));

    expect(card).toContain("rounded-card bg-surface p-7");
    expect(card).toContain("max-[761px]:rounded-card-compact max-[761px]:p-5");
    expect(renderToStaticMarkup(PageSection(section))).not.toContain("bg-surface");
  });
});
