import { createTranslator } from "next-intl";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

import ErrorPage from "../../src/app/error";
import NotFoundPage from "../../src/app/not-found";
import { loadMessages } from "../../src/i18n/message-files";
import { renderPage } from "./render-page";

const request = vi.hoisted(() => ({ locale: "en" as "en" | "fr" }));

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({
      locale: request.locale,
      messages: loadMessages(request.locale),
      namespace,
    }),
}));

const countOf = (markup: string, part: string) => markup.split(part).length - 1;

describe("the not-found page", () => {
  it.each([
    ["en", "Page not found", "Back to home"],
    ["fr", "Page introuvable", "Retour à l&#x27;accueil"],
  ] as const)("says 404, its title, and leads home (%s)", async (locale, title, link) => {
    request.locale = locale;
    const markup = await renderPage(createElement(NotFoundPage), [], locale);

    expect(countOf(markup, "<main")).toBe(1);
    expect(countOf(markup, "<h1")).toBe(1);
    expect(markup).toMatch(new RegExp(`404</span></p>.*<h1[^>]*>${title}</h1>`));
    expect(markup).toContain("data-system-page");
    expect(countOf(markup, "<a ")).toBe(1);
    expect(markup).toMatch(new RegExp(`<a [^>]*href="/"[^>]*>${link}</a>`));
  });
});

describe("the error page", () => {
  it("says Error, its title and one Try again button, never the error itself", async () => {
    const props = { retry: () => undefined, error: new Error("secret detail") };
    const markup = await renderPage(createElement(ErrorPage, props), [ErrorPage]);

    expect(countOf(markup, "<main")).toBe(1);
    expect(countOf(markup, "<h1")).toBe(1);
    expect(markup).toMatch(/text-negative"><svg.*Error<\/p>.*<h1[^>]*>Something went wrong<\/h1>/);
    expect(markup).toContain("data-system-page");
    expect(countOf(markup, "<button")).toBe(1);
    expect(markup).toContain(">Try again</button>");
    expect(markup).not.toContain("secret detail");
  });
});
