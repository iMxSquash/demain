import { Tray } from "@phosphor-icons/react/ssr";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CountBadge, DataTable, EmptyState, Pill } from "../../src/components/data-display";

describe("DataTable", () => {
  const markup = renderToStaticMarkup(
    DataTable({ caption: "Recorded rates", children: createElement("tbody") }),
  );

  it("shows its caption and names the scroll region with it", () => {
    expect(markup).toContain("<caption>Recorded rates</caption>");
    expect(markup).toContain('aria-label="Recorded rates"');
  });

  it("names the scroll region with a shorter label when given one", () => {
    const named = renderToStaticMarkup(
      DataTable({
        caption: "A long caption",
        regionLabel: "Short",
        children: createElement("tbody"),
      }),
    );

    expect(named).toContain('aria-label="Short"');
    expect(named).toContain("<caption>A long caption</caption>");
  });

  it("aligns its caption left, since a caption is centred by default", () => {
    expect(markup).toContain("[&amp;_caption]:text-left");
  });

  it("scrolls inside a focusable region, never the page", () => {
    expect(markup).toContain('role="region"');
    expect(markup).toContain('tabindex="0"');
    expect(markup).toContain("relative overflow-x-auto");
  });

  it("sits in a card with narrow padding of 16 and wide padding of 24", () => {
    expect(markup).toContain("rounded-card bg-surface p-4 @3xl:p-6");
  });

  it("gives rows 48 px and a hairline above them", () => {
    expect(markup).toContain("[&amp;_tbody_td]:h-12");
    expect(markup).toContain("[&amp;_tbody_tr]:border-divider");
  });
});

describe("Pill (DESIGN.md section 25, status tags)", () => {
  it("is a 26 px bordered pill, padding 0 10 px, 13 px, neutral in text by default", () => {
    const markup = renderToStaticMarkup(Pill({ children: "Draft" }));

    for (const token of ["h-6.5", "rounded-pill", "border", "px-2.5", "text-caption"]) {
      expect(markup).toContain(token);
    }
    expect(markup).toContain("border-border-glass text-text");
    expect(markup).not.toContain("bg-");
  });

  it("draws Cancelled and Archived in text-muted", () => {
    const markup = renderToStaticMarkup(Pill({ tone: "muted", children: "Archived" }));

    expect(markup).toContain("border-border-glass text-text-muted");
  });

  it("draws Overdue in warning with its 15 px icon, so colour is never alone", () => {
    const markup = renderToStaticMarkup(Pill({ tone: "warning", children: "Overdue" }));

    expect(markup).toContain("text-warning");
    expect(markup).not.toContain("warning-tint");
    expect(markup).toMatch(/<svg[^>]*width="15"[^>]*aria-hidden="true"[^>]*>.*<\/svg>Overdue/);
  });

  it("draws Estimate with a dashed border-control border, the word kept", () => {
    const markup = renderToStaticMarkup(Pill({ tone: "estimate", children: "Estimate" }));

    expect(markup).toContain("border-dashed border-border-control");
    expect(markup).toContain(">Estimate<");
  });

  it("draws the icon it is given at 15 px, and none by default", () => {
    expect(renderToStaticMarkup(Pill({ children: "Draft" }))).not.toContain("<svg");
    expect(renderToStaticMarkup(Pill({ icon: Tray, children: "To categorize" }))).toMatch(
      /<svg[^>]*width="15"/,
    );
  });

  it("is a status, not a control", () => {
    const markup = renderToStaticMarkup(Pill({ children: "Archived" }));

    expect(markup).not.toContain("<button");
    expect(markup).not.toContain("<a ");
  });
});

describe("CountBadge", () => {
  it("is 24 px on the control tone, in 13 px", () => {
    const markup = renderToStaticMarkup(CountBadge({ count: 12 }));

    expect(markup).toContain("h-6");
    expect(markup).toContain("min-w-6");
    expect(markup).toContain("bg-control");
    expect(markup).toContain("text-caption");
    expect(markup).toContain(">12<");
  });

  it("hides its digits from assistive technology when decorative", () => {
    const markup = renderToStaticMarkup(CountBadge({ count: 3, decorative: true }));

    expect(markup).toContain('aria-hidden="true"');
  });

  it("takes layout classes", () => {
    const markup = renderToStaticMarkup(CountBadge({ count: 0, className: "ml-auto" }));

    expect(markup).toContain("ml-auto");
  });
});

describe("EmptyState", () => {
  it("limits a line to 36 characters", () => {
    const markup = renderToStaticMarkup(EmptyState({ children: "Nothing yet." }));

    expect(markup).toContain("max-w-[36ch]");
  });

  it("is centred muted text with no fill of its own", () => {
    const markup = renderToStaticMarkup(EmptyState({ children: "Nothing yet." }));

    expect(markup).toContain("items-center");
    expect(markup).toContain("px-4 py-8 text-center text-text-muted");
    expect(markup).not.toContain("bg-");
  });

  it("draws its icon in a 48 px bordered circle only when it is given one", () => {
    const withIcon = renderToStaticMarkup(EmptyState({ icon: Tray, children: "Nothing yet." }));

    expect(withIcon).toMatch(
      /<span class="grid size-12 place-items-center rounded-full border border-border-glass"><svg/,
    );
    expect(withIcon).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(EmptyState({ children: "Nothing yet." }))).not.toContain("<svg");
  });

  it("offers one secondary action as a link of at least 44 px", () => {
    const markup = renderToStaticMarkup(
      EmptyState({
        action: { href: "#new-heading", label: "Add" },
        children: "Nothing yet.",
      }),
    );

    expect(markup).toContain('href="#new-heading"');
    expect(markup).toContain("min-h-11");
    expect(markup.match(/<a /g)).toHaveLength(1);
  });

  it("shows no action when there is none", () => {
    const markup = renderToStaticMarkup(EmptyState({ children: "Nothing yet." }));

    expect(markup).not.toContain("<a ");
  });
});
