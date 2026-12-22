import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SurplusStep } from "../../../src/app/transactions/surplus-step";
import { AmountsProvider } from "../../../src/components/amount";
import messages from "../../../messages/en.json";

const render = (suggestedAccountId: string) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(
        AmountsProvider,
        { hidden: true } as ComponentProps<typeof AmountsProvider>,
        createElement(SurplusStep, {
          choice: { depositedText: "$150.00", surplusText: "$50.00", suggestedAccountId },
          currency: "USD",
          sourceName: "Current",
          destinationName: "Savings",
          targets: [{ id: 3, name: "Reserve" }],
          isPending: false,
          onCancel: () => undefined,
        }),
      ),
    ),
  );

describe("the surplus step while amounts are hidden", () => {
  it.each([
    ["sent to another account", "3"],
    ["kept in the source", ""],
  ])("blurs every amount of a surplus %s", (_, suggestedAccountId) => {
    const html = render(suggestedAccountId);
    const blurred =
      /<span data-amount="" class="amount-hidden" aria-hidden="true">([^<]*)<\/span>/g;

    // The warning holds both amounts, the confirm button the deposited one.
    expect([...html.matchAll(blurred)].map((match) => match[1])).toEqual([
      "$150.00",
      "$50.00",
      "$150.00",
    ]);
    expect(html.replaceAll(blurred, "")).not.toContain("$");
  });
});
