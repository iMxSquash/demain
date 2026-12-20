import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AmountsProvider } from "../../../src/components/amount";
import { AddTransactionKeypad } from "../../../src/app/transactions/add-transaction-keypad";
import { AddTransactionRecap } from "../../../src/app/transactions/add-transaction-recap";
import { AmountDisplayInput } from "../../../src/app/transactions/amount-display-input";
import { KindSegments } from "../../../src/app/transactions/kind-segments";
import messages from "../../../messages/en.json";

function render(element: ReactElement, amountsHidden = false): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(
        AmountsProvider,
        { hidden: amountsHidden } as ComponentProps<typeof AmountsProvider>,
        element,
      ),
    ),
  );
}

const noop = () => {};
const display = (direction: "out" | "in" | "neutral") =>
  render(createElement(AmountDisplayInput, { id: "amount", direction, currency: "EUR" }));

describe("the amount display (DESIGN section 27)", () => {
  it("is the display size, 48 px under 761 px, weight 300, centred", () => {
    const markup = display("out");

    expect(markup).toContain("text-display ");
    expect(markup).toContain("max-[761px]:text-display-compact");
    expect(markup).toContain("font-light");
    expect(markup).toContain("justify-center");
  });

  it("writes money out with an uncoloured U+2212 minus, never in negative", () => {
    const markup = display("out");

    expect(markup).toContain(">\u2212</span>");
    expect(markup).not.toContain("text-negative");
    expect(markup).not.toContain("text-positive");
  });

  it("writes money in with a + and its digits in positive", () => {
    const markup = display("in");

    expect(markup).toMatch(/<div class="[^"]*text-positive[^"]*"/);
    expect(markup).toContain(">+</span>");
  });

  it("draws a transfer with the named ArrowsLeftRight icon, no sign and no colour", () => {
    const markup = display("neutral");

    expect(markup).toContain('aria-label="Internal transfer"');
    expect(markup).not.toMatch(/>[+\u2212]<\/span>/);
    expect(markup).not.toContain("text-positive");
  });

  it("marks a refused step with a 2 px negative rule under the figure", () => {
    expect(display("out")).toContain("border-b-2 border-transparent");
    expect(display("out")).toContain("has-[[aria-invalid=true]]:border-negative");
  });
});

describe("the type segments (DESIGN section 27)", () => {
  const markup = render(
    createElement(KindSegments, {
      name: "kind",
      legend: "Type",
      options: ["expense", "income", "transfer", "interest"] as const,
      value: "expense",
      onChange: noop,
      labelOf: (kind: string) => kind,
    }),
  );

  it("are neutral: the chosen pill is the primary one of the segmented control", () => {
    expect(markup).toContain('class="segmented ');
    expect(markup).not.toContain("raised");
    expect(markup).not.toMatch(/text-(positive|negative)/);
  });

  it("stack the icon over the word, 52 px high, under 761 px", () => {
    expect(markup).toContain("max-[761px]:[&amp;_label]:flex-col");
    expect(markup).toContain("max-[761px]:[&amp;_label]:min-h-13");
  });
});

describe("the keypad keys (DESIGN section 27)", () => {
  it("are 52 px on control, radius 16, and scale to 0.97 when pressed", () => {
    const markup = render(
      createElement(AddTransactionKeypad, { onKey: noop, separator: ",", hasDecimals: true }),
    );
    const keys = [...markup.matchAll(/<button [^>]*class="([^"]*)"/g)].map((match) => match[1]);

    expect(keys).toHaveLength(12);
    for (const key of keys) {
      expect(key).toContain("bg-control ");
      expect(key).toContain("rounded-control");
      expect(key).toContain("motion-press");
      expect(key).toContain("font-light");
    }
  });
});

describe("the recap (DESIGN section 27)", () => {
  const recap = (amountsHidden: boolean, kind: "expense" | "income" = "income") =>
    render(
      createElement(AddTransactionRecap, {
        recap: {
          amount: { kind, sign: kind === "income" ? "in" : "out", formatted: "€42.00" },
          label: { text: "Market", categoryId: null },
          save: { kind, formattedAmount: "€42.00", destinationName: null },
        },
        kind,
        kindOptions: ["expense", "income"],
        kindLabel: (option: string) => option,
        amount: "42",
        label: "Market",
        categoryId: "",
        currency: "EUR",
        categoryOptions: [],
        resultCount: 0,
        onChange: noop,
      } as ComponentProps<typeof AddTransactionRecap>),
      amountsHidden,
    );

  it("puts its amount through Amount, so Hide amounts blurs it", () => {
    expect(recap(false)).toContain('data-amount=""');
    expect(recap(true)).toMatch(/data-amount="" class="amount-hidden" aria-hidden="true"/);
  });

  it("writes money in green with its +, money out uncoloured", () => {
    expect(recap(false)).toMatch(/text-positive"><span data-amount="">\+€42\.00/);
    expect(recap(false, "expense")).not.toMatch(/text-(positive|negative)/);
  });
});
