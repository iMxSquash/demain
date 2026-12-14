import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ThemeToggle } from "../../../src/app/theme/theme-toggle";

vi.mock("../../../src/app/theme/actions", () => ({ setThemeAction: async () => {} }));

/** Every button of the markup with the attributes the toggle relies on. */
function buttonsOf(html: string) {
  return [...html.matchAll(/<button ([^>]*)>/g)].map((match) => {
    const attributes = match[1] ?? "";
    const read = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(attributes)?.[1];
    return {
      type: read("type"),
      name: read("name"),
      value: read("value"),
      pressed: read("aria-pressed"),
      label: read("aria-label"),
    };
  });
}

describe("theme toggle", () => {
  const html = renderToStaticMarkup(createElement(ThemeToggle, { label: "Dark theme" }));

  it("posts the opposite theme with one of two submit buttons of the same name", () => {
    expect(html.match(/<form/g)).toHaveLength(1);
    expect(buttonsOf(html)).toEqual([
      { type: "submit", name: "theme", value: "light", pressed: "true", label: "Dark theme" },
      { type: "submit", name: "theme", value: "dark", pressed: "false", label: "Dark theme" },
    ]);
  });

  // The form replay script React adds for a mocked action is not the toggle's: it renders no style.
  it("renders no style attribute", () => {
    expect(html).not.toContain("style=");
  });
});
