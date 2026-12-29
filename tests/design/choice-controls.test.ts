import { CalendarBlank, Tray } from "@phosphor-icons/react/ssr";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import messages from "../../messages/en.json";
import { Checkbox } from "../../src/components/checkbox";
import { ChoiceChips, type ChipOption } from "../../src/components/choice-chips";
import { Disclosure } from "../../src/components/disclosure";
import { FileInput } from "../../src/components/file-input";
import { Notice } from "../../src/components/notice";

function render(element: ReactElement): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      element,
    ),
  );
}

describe("Checkbox", () => {
  it("sits in a row of at least 44 px", () => {
    const markup = render(createElement(Checkbox, { name: "x", label: "Has header" }));

    expect(markup).toContain("min-h-11");
    expect(markup).toContain("Has header");
  });

  it("draws a 20 px native box that a label wraps", () => {
    const markup = render(createElement(Checkbox, { name: "x", label: "Has header" }));

    expect(markup).toContain('type="checkbox"');
    expect(markup).toContain("size-5");
    expect(markup).toContain("rounded-checkbox border-[1.5px] border-border-control");
    expect(markup).toMatch(/^<label[^>]*>.*<input/);
  });

  it("is a 44 px square without a visible label, named by aria-label", () => {
    const markup = render(createElement(Checkbox, { "aria-label": "Select row 3" }));

    expect(markup).toContain('aria-label="Select row 3"');
    expect(markup).toContain("min-h-11");
    expect(markup).toContain("min-w-11");
  });

  it("fills with ink when checked and never with blue", () => {
    const markup = render(createElement(Checkbox, { name: "x", label: "L" }));

    expect(markup).toContain("checked:bg-primary");
    expect(markup).toContain("border-on-primary");
    expect(markup).not.toContain("accent");
  });

  it("keeps the checked state the caller sets", () => {
    const markup = render(createElement(Checkbox, { name: "x", label: "L", defaultChecked: true }));

    expect(markup).toContain('checked=""');
  });

  it("marks a disabled box with colours, never with opacity", () => {
    const markup = render(createElement(Checkbox, { name: "x", label: "L", disabled: true }));

    expect(markup).toContain("disabled:bg-transparent");
    expect(markup).toContain("disabled:border-border-glass");
    expect(markup).not.toContain("opacity-50");
  });
});

describe("FileInput", () => {
  const markup = render(createElement(FileInput, { id: "file", name: "file", multiple: true }));

  it("keeps a native file input, visually hidden but focusable", () => {
    expect(markup).toContain('type="file"');
    expect(markup).toContain('id="file"');
    expect(markup).toContain('name="file"');
    expect(markup).toContain("sr-only");
    expect(markup).not.toContain("hidden ");
    expect(markup).not.toContain('tabindex="-1"');
  });

  it("shows a button that is the label of the input, worded for one file or several", () => {
    expect(markup).toMatch(/<label[^>]*for="file"[^>]*><svg.*<\/svg>Choose files<\/label>/);
    expect(render(createElement(FileInput, { id: "one" }))).toContain("Choose a file</label>");
    expect(markup).toContain("bg-control");
    expect(markup).toContain("min-h-11");
  });

  it("announces the number of files politely, only where it takes several", () => {
    expect(markup).toContain('aria-live="polite"');
    expect(render(createElement(FileInput, { id: "one" }))).not.toContain("aria-live");
  });

  it("rings the button when the input has keyboard focus", () => {
    expect(markup).toContain("peer-focus-visible:outline-focus");
    expect(markup.indexOf('type="file"')).toBeLessThan(markup.indexOf("<label"));
  });

  it("says that no file is chosen next to the button", () => {
    expect(markup).toMatch(/text-caption text-text-muted"[^>]*>No file chosen/);
  });

  it("says that files can be dropped only where they can", () => {
    const zone = render(createElement(FileInput, { id: "f", isDropZone: true }));

    expect(zone).toContain("border-dashed");
    expect(zone).not.toContain("No file chosen");
    expect(markup).not.toContain("border-dashed");
  });

  it("passes the field links to the input", () => {
    const linked = render(
      createElement(FileInput, { id: "f", "aria-describedby": "f-hint", "aria-invalid": true }),
    );

    expect(linked).toContain('aria-describedby="f-hint f-name"');
    expect(linked).toContain('aria-invalid="true"');
  });

  it("describes the input with the chosen file name, which is shown next to the button", () => {
    expect(markup).toContain('aria-describedby="file-name"');
    expect(markup).toContain('id="file-name"');
  });

  it("marks a disabled button with colours, never with opacity", () => {
    const disabled = render(createElement(FileInput, { id: "f", disabled: true }));

    expect(disabled).toContain("peer-disabled:bg-transparent");
    expect(disabled).toContain("peer-disabled:border-border-glass");
  });
});

describe("Disclosure", () => {
  const markup = render(createElement(Disclosure, { summary: "More options" }, "Body"));

  it("is a native details between two divider hairlines", () => {
    expect(markup).toMatch(/^<details[^>]*border-y[^>]*border-divider/);
    expect(markup).toContain("<summary");
    expect(markup).toContain("More options");
    expect(markup).toContain("Body");
  });

  it("can leave out the hairline under it", () => {
    const topOnly = render(createElement(Disclosure, { summary: "S", edges: "top" }, "B"));

    expect(topOnly).toMatch(/^<details[^>]*border-t[^>]*border-divider/);
    expect(topOnly).not.toContain("border-y");
  });

  it("has a 48 px regular summary in body size", () => {
    expect(markup).toMatch(/<summary class="[^"]*min-h-12[^"]*text-body/);
    expect(markup).not.toContain("font-medium");
  });

  it("has a muted 20 px chevron that takes the text colour on hover and turns in the enter duration", () => {
    const chevron = /<span aria-hidden="true" class="([^"]*)"><svg[^>]*width="20"/.exec(
      markup,
    )?.[1];

    expect(chevron).toContain("text-text-muted");
    // By child, never by group: an open disclosure leaves the chevron of the one inside it alone.
    expect(markup).toContain("[&amp;[open]&gt;summary&gt;span:last-child]:rotate-180");
    expect(chevron).toContain("[transition-duration:var(--motion-duration-enter)]");
    // "&" and ">" are escaped in the markup.
    expect(markup).toContain("hover-fine:[&amp;&gt;span:last-child]:text-text");
  });

  it("is closed by default and opens when asked", () => {
    expect(markup).not.toMatch(/<details[^>]* open/);
    const open = render(createElement(Disclosure, { summary: "S", open: true }, "B"));

    expect(open).toMatch(/<details[^>]* open/);
  });

  it("fades its content in without a rise", () => {
    expect(markup).toContain("motion-enter [--motion-offset:0px]");
  });
});

describe("Notice", () => {
  const markup = render(
    createElement(Notice, { id: "n1" } as ComponentProps<typeof Notice>, "Check this."),
  );

  it("starts with the word Warning in the warning colour, so colour is never alone", () => {
    expect(markup).toContain("Warning:");
    expect(markup).toMatch(/<strong class="font-medium text-warning">Warning:/);
    expect(markup).toContain("Check this.");
  });

  it("is a control panel with the control radius, padding 14 16 and a 20 px icon in the state colour", () => {
    expect(markup).toMatch(
      /^<div id="n1" class="[^"]*rounded-control bg-control px-4 py-3\.5 text-text/,
    );
    expect(markup).toMatch(/<span class="[^"]*text-warning"><svg[^>]*width="20"/);
  });

  it("is static text when it warns", () => {
    expect(markup).not.toContain("role=");
  });

  it("is an alert that starts with the word Error in the negative colour", () => {
    const error = render(
      createElement(Notice, { tone: "error" } as ComponentProps<typeof Notice>, "Not saved."),
    );

    expect(error).toContain('role="alert"');
    expect(error).toMatch(/<strong class="font-medium text-negative">Error:/);
    expect(error).toMatch(/<span class="[^"]*text-negative"><svg/);
    expect(error).not.toContain("text-warning");
  });

  it("takes another opening word, such as the Problem of a simulation", () => {
    const problem = render(
      createElement(Notice, { label: "Problem:" } as ComponentProps<typeof Notice>, "No rate."),
    );

    expect(problem).toMatch(/text-warning">Problem:/);
    expect(problem).not.toContain("Warning:");
  });
});

describe("ChoiceChips (DESIGN.md section 25, choice chips)", () => {
  function chips(layout: "row" | "tiles" | "icons", options: readonly ChipOption[]): string {
    return render(
      createElement(ChoiceChips, {
        id: "when",
        legend: "When",
        name: "when",
        value: options[0]?.value ?? "",
        onChange: () => undefined,
        options,
        layout,
      }),
    );
  }
  function labelOf(markup: string, word: string): string {
    const labels = markup.match(/<label[^>]*>.*?<\/label>/g) ?? [];
    return labels.find((label) => label.includes(word)) ?? "";
  }

  const row = chips("row", [
    { value: "yesterday", label: "Yesterday" },
    { value: "today", label: "Today", tone: "today" },
    { value: "later", label: "Later", icon: Tray, tone: "later" },
    { value: "pick", label: "Pick a date", icon: CalendarBlank },
    { value: "off", label: "Off", disabled: true },
  ]);

  it("draws a 44 px control pill, padding 0 18 px, 15 px, 8 px apart", () => {
    const chip = labelOf(row, "Yesterday");

    for (const token of [
      "min-h-11",
      "rounded-pill",
      "px-4.5",
      "text-body",
      "bg-control",
      "motion-press",
    ]) {
      expect(chip).toContain(token);
    }
    expect(row).toContain("flex flex-wrap gap-2");
  });

  it("turns primary when chosen, and hovers only when not chosen on a precise pointer", () => {
    const chip = labelOf(row, "Yesterday");

    expect(chip).toContain("has-[:checked]:bg-primary has-[:checked]:text-on-primary");
    expect(chip).toContain(
      "not-has-[:checked]:not-has-[:disabled]:hover-fine:bg-control-fill-hover",
    );
    expect(row).not.toMatch(/\shover:/);
  });

  it("rings the chip when its radio has keyboard focus", () => {
    expect(labelOf(row, "Yesterday")).toContain("has-[:focus-visible]:outline-focus");
  });

  it("draws the icon of a pill bare at 20 px, with no disc", () => {
    const chip = labelOf(row, "Pick a date");

    expect(chip).toMatch(/<svg[^>]*width="20"/);
    expect(chip).not.toContain("size-8");
  });

  it("draws later transparent with a dashed border-control border and the Tray icon", () => {
    const chip = labelOf(row, "Later");

    expect(chip).toContain("border-dashed border-border-control bg-transparent");
    expect(chip).toContain("not-has-[:checked]:not-has-[:disabled]:hover-fine:bg-control-hover");
    expect(chip).not.toContain("bg-control ");
    expect(chip).not.toContain("warning");
  });

  it("marks today with a 14 x 2 px bar in currentColor, 7 px from the bottom, no shadow or blue", () => {
    const chip = labelOf(row, "Today");

    for (const token of [
      "after:absolute",
      "after:bottom-1.75",
      "after:h-0.5",
      "after:w-3.5",
      "after:bg-current",
    ]) {
      expect(chip).toContain(token);
    }
    expect(row).not.toContain("shadow");
    expect(row).not.toContain("accent");
  });

  it("draws a disabled chip transparent with a dashed border-glass border", () => {
    const chip = labelOf(row, "Off");

    expect(chip).toContain("has-[:disabled]:border-dashed has-[:disabled]:border-border-glass");
    expect(chip).toContain("has-[:disabled]:bg-transparent has-[:disabled]:text-text-muted");
    expect(chip).toMatch(/<input[^>]*disabled/);
  });

  it("draws 76 px tiles, four columns 8 px apart, with a 32 px bordered disc and an 18 px icon", () => {
    const tiles = chips("tiles", [{ value: "food", label: "Food", icon: Tray }]);

    expect(tiles).toContain("grid grid-cols-4 gap-2");
    expect(tiles).toContain("min-h-19");
    expect(tiles).toContain("rounded-control");
    expect(tiles).toContain("text-caption");
    expect(tiles).toMatch(
      /size-8[^"]*border border-border-glass[^"]*group-has-\[:checked\]\/chip:border-on-primary\/40/,
    );
    expect(tiles).toMatch(/<svg[^>]*width="18"/);
    // A word longer than a 375 px tile breaks inside it instead of overflowing.
    expect(tiles).toContain('<span class="max-w-full wrap-anywhere">Food</span>');
  });

  it("draws icon chips as 44 px circles whose word is read, not seen", () => {
    const icons = chips("icons", [{ value: "tray", label: "Tray", icon: Tray }]);

    expect(icons).toContain("size-11");
    expect(icons).toContain("rounded-pill");
    expect(icons).toContain('<span class="sr-only">Tray</span>');
  });
});
