import { CheckCircle, WarningCircle } from "@phosphor-icons/react/ssr";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "../../../messages/en.json";
import { Icon } from "../../../src/components/icon";
import { ToastProvider, type Notice } from "../../../src/app/feedback/toast-provider";

function iconMarkup(icon: typeof CheckCircle): string {
  return renderToStaticMarkup(createElement(Icon, { icon }));
}

function render(notice: Notice | null): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      // The casts only satisfy `createElement`, which wants `children` among the props even when
      // it is passed as the third argument, as the lint rule requires.
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(
        ToastProvider,
        { notice } as ComponentProps<typeof ToastProvider>,
        createElement("p", null, "page"),
      ),
    ),
  );
}

describe("ToastProvider rendered by the server", () => {
  it("keeps both live regions in the page when there is no notice", () => {
    const markup = render(null);

    expect(markup).toContain('role="status"');
    expect(markup).toContain('role="alert"');
    expect(markup).not.toContain("Success.");
  });

  it("puts a success in the status region with its kind word and an uncoloured check", () => {
    const markup = render({ id: "a", kind: "success", message: "Account archived." });
    const statusRegion = markup.slice(
      markup.indexOf('role="status"'),
      markup.indexOf('role="alert"'),
    );

    expect(statusRegion).toContain("Success.");
    expect(statusRegion).toContain("Account archived.");
    expect(statusRegion).toContain(`<span>${iconMarkup(CheckCircle)}</span>`);
    expect(statusRegion).toContain('<strong class="font-medium">Success.');
    expect(statusRegion).not.toContain("positive");
  });

  it("puts an error in the alert region with its kind word and icon in the negative colour", () => {
    const markup = render({ id: "b", kind: "error", message: "Nothing was saved." });
    const alertRegion = markup.slice(markup.indexOf('role="alert"'));

    expect(alertRegion).toContain("Error.");
    expect(alertRegion).toContain("Nothing was saved.");
    expect(alertRegion).toContain(
      `<span class="text-negative">${iconMarkup(WarningCircle)}</span>`,
    );
    expect(alertRegion).toContain('<strong class="font-medium text-negative">Error.');
    expect(markup.slice(0, markup.indexOf('role="alert"'))).not.toContain("Nothing was saved.");
  });

  it("is a bordered floating surface on three columns, without a disc or a shadow", () => {
    const markup = render({ id: "a", kind: "success", message: "Done." });

    expect(markup).toContain("grid-cols-[20px_minmax(0,1fr)_44px]");
    expect(markup).toContain("min-h-15");
    expect(markup).toContain("rounded-control border border-border-glass bg-surface-float");
    expect(markup).toContain("py-2 pr-2 pl-4");
    expect(markup).not.toContain("shadow");
    expect(markup).not.toContain("rounded-full");
  });

  it("centres its region, 420 px wide at most", () => {
    expect(render(null)).toMatch(
      /data-toast-region="true" class="[^"]*inset-x-4[^"]*mx-auto max-w-105/,
    );
  });

  it("enters through the stylesheet, never through a state written in the HTML", () => {
    const markup = render({ id: "a", kind: "success", message: "Done." });

    expect(markup).toContain("motion-enter");
    expect(markup).not.toContain("style=");
  });

  it("gives the dismiss button a name and the plain 44 px round button", () => {
    const markup = render({ id: "a", kind: "success", message: "Done." });

    expect(markup).toContain('aria-label="Dismiss the notification"');
    // The shared plain round button: 44 px (tests/design/button.test.ts).
    expect(markup).toMatch(/aria-label="Dismiss the notification" class="_round_\S* _plain_/);
  });
});
