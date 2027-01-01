import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StepProgress } from "../../src/components/step-progress";
import messages from "../../messages/en.json";

function render(step: number, count: number): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(StepProgress, { step, count }),
    ),
  );
}

describe("StepProgress", () => {
  it.each([3, 4])("hides the %i segments from assistive technology", (count) => {
    const markup = render(2, count);
    const segments = markup.match(/<div aria-hidden="true"[^>]*>(.*?)<\/div>/)?.[1] ?? "";

    expect(segments.match(/<span[^>]*><span[^>]*><\/span><\/span>/g)).toHaveLength(count);
    expect(segments.match(/bg-primary/g)).toHaveLength(2);
    expect(markup).not.toContain("style=");
  });

  it("announces the step politely", () => {
    const markup = render(2, 4);

    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain("Step 2 of 4");
  });
});
