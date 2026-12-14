import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Amount, AmountsProvider } from "../../src/components/amount";

function render(hidden: boolean | undefined): string {
  const amount = createElement(Amount, null, "1 234,56 €");
  return renderToStaticMarkup(
    hidden === undefined
      ? amount
      : // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
        createElement(AmountsProvider, { hidden, children: amount }),
  );
}

describe("Amount", () => {
  it("blurs and hides the amount from assistive technology when amounts are hidden", () => {
    expect(render(true)).toBe(
      '<span data-amount="" class="amount-hidden" aria-hidden="true">1 234,56 €</span>',
    );
  });

  it("renders no class and no aria-hidden when amounts are shown", () => {
    expect(render(false)).toBe('<span data-amount="">1 234,56 €</span>');
  });

  it("shows the amount without a provider", () => {
    expect(render(undefined)).toBe('<span data-amount="">1 234,56 €</span>');
  });
});
