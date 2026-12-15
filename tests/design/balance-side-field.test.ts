import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import messages from "../../messages/en.json";
import { BalanceSideField } from "../../src/app/balance-side-field";

function render(error?: string): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(BalanceSideField, { name: "side", value: "debit", error }),
    ),
  );
}

describe("BalanceSideField", () => {
  it("links the shared field error to its radios and marks the chosen one invalid", () => {
    const markup = render("Choose a side.");

    expect(markup).toMatch(/<p id="side-error" role="alert".*Error: Choose a side\./);
    expect(markup.match(/aria-describedby="side-error"/g)).toHaveLength(2);
    expect(markup.match(/<input[^>]*aria-invalid="true"[^>]*>/g)).toEqual([
      expect.stringContaining('value="debit"'),
    ]);
  });

  it("links nothing without an error", () => {
    expect(render()).not.toMatch(/aria-describedby|aria-invalid|role="alert"/);
  });
});
