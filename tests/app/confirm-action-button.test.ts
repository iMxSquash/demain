import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "../../messages/en.json";
import { ConfirmActionButton } from "../../src/app/confirm-action-button";
import { ConfirmationBody, Modal } from "../../src/app/modal";

function render(): string {
  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "en", messages } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(ConfirmActionButton, {
        action: async () => {},
        label: "Archive",
        subject: "Savings",
        title: "Archive this account?",
        message: "It leaves the active list.",
        confirmLabel: "Archive",
      }),
    ),
  );
}

describe("ConfirmActionButton rendered by the server", () => {
  it("renders a closed dialog named by its title, next to the opening button", () => {
    const markup = render();

    expect(markup).toContain("<dialog");
    expect(markup).toContain("aria-labelledby=");
    expect(markup).not.toMatch(/<dialog[^>]* open/);
    expect(markup).toContain("Archive");
  });

  it("holds no content and no inline style until it is opened", () => {
    const markup = render();

    expect(markup).not.toContain("Archive this account?");
    expect(markup).not.toContain("style=");
  });

  it("is limited to 420 px over the backdrop token", () => {
    const markup = render();

    expect(markup).toContain("max-w-105");
    expect(markup).toContain("backdrop:bg-backdrop");
  });
});

describe("Modal with a confirmation", () => {
  const markup = renderToStaticMarkup(
    createElement(
      Modal,
      { isOpen: true, onClose: () => {}, title: "Archive Savings?" } as ComponentProps<
        typeof Modal
      >,
      createElement(
        ConfirmationBody,
        { message: "It leaves the active list." } as ComponentProps<typeof ConfirmationBody>,
        createElement("button", null, "Cancel"),
      ),
    ),
  );

  it("is a surface of radius 28, 24 under 761 px, with padding 28 and no shadow", () => {
    expect(markup).toContain("rounded-card bg-surface p-7 max-[761px]:rounded-card-compact");
    expect(markup).not.toContain("shadow");
  });

  it("writes its title in the title size at the regular weight, and its message muted", () => {
    expect(markup).toMatch(/<h2[^>]* class="text-title">Archive Savings\?/);
    expect(markup).toContain('<p class="text-text-muted">It leaves the active list.</p>');
  });
});
