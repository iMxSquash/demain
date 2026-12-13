import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Check } from "@phosphor-icons/react/ssr";

import { Icon } from "../../src/components/icon";

function render(label?: string): string {
  return renderToStaticMarkup(createElement(Icon, { icon: Check, label }));
}

describe("Icon", () => {
  it("is hidden from assistive technology when it has no label", () => {
    expect(render()).toContain('aria-hidden="true"');
  });

  it("is drawn in currentColor at 20 px with no inline style", () => {
    const markup = render();

    expect(markup).toContain('fill="currentColor"');
    expect(markup).toContain('width="20"');
    expect(markup).toContain('height="20"');
    expect(markup).not.toContain("style=");
  });

  it("exposes its label as an accessible name instead of being hidden", () => {
    const markup = render("Saved");

    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Saved"');
    expect(markup).not.toContain("aria-hidden");
  });

  it("draws the Light weight by default (DESIGN.md section 22, Icons)", () => {
    const light = renderToStaticMarkup(
      createElement(Check, { size: 20, weight: "light", "aria-hidden": true }),
    );
    const regular = renderToStaticMarkup(
      createElement(Check, { size: 20, weight: "regular", "aria-hidden": true }),
    );

    expect(render()).toBe(light);
    expect(render()).not.toBe(regular);
  });
});
