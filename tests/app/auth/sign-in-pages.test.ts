import { createTranslator } from "next-intl";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "../../../src/app/auth/auth-form";
import LoginPage from "../../../src/app/login/page";
import TotpPage from "../../../src/app/login/totp/page";
import SetupPage from "../../../src/app/setup/page";
import { Logo } from "../../../src/components/logo";
import { loadMessages } from "../../../src/i18n/message-files";
import { renderPage } from "../render-page";

const state = vi.hoisted(() => ({ hasOwner: true, locale: "en" as "en" | "fr" }));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirected to ${path}`);
  },
}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: state.locale, messages: loadMessages(state.locale), namespace }),
}));
vi.mock("../../../src/storage/with-database", () => ({ withDatabase: () => state.hasOwner }));
vi.mock("../../../src/app/auth/session", () => ({
  readSession: async () => ({ mfaPending: true }),
}));
vi.mock("../../../src/app/login/actions", () => ({
  loginAction: async () => null,
  verifyTotpAction: async () => null,
}));
vi.mock("../../../src/app/setup/actions", () => ({ setupAction: async () => null }));

afterEach(() => vi.unstubAllEnvs());

const TOKEN = "unit-setup-token-not-a-secret-0123456789";

function render(
  Page: () => Promise<ReactNode>,
  { hasOwner, locale = "en", token = TOKEN }: PageState,
) {
  Object.assign(state, { hasOwner, locale });
  vi.stubEnv("DEMAIN_DATA_DIR", "/unused");
  vi.stubEnv("DEMAIN_SETUP_TOKEN", token);
  return renderPage(createElement(Page as () => ReactNode), [AuthForm, Logo], locale);
}

interface PageState {
  hasOwner: boolean;
  locale?: "en" | "fr";
  token?: string;
}

const h1s = (markup: string) =>
  [...markup.matchAll(/<h1[^>]*>([^<]*)<\/h1>/g)].map((match) => match[1]);

const attribute = (tag: string, name: string) =>
  tag
    .match(/ [\w-]+="[^"]*"/g)
    ?.find((part) => part.startsWith(` ${name}="`))
    ?.split('"')[1];

/** Each field in order: its label, its name, its type and its autocomplete. */
const fieldsOf = (markup: string) =>
  [...markup.matchAll(/<label for="([^"]*)"[^>]*>([^<]*)<\/label>/g)].map(([, id, label]) => {
    const input = markup.match(/<input[^>]*>/g)!.find((tag) => attribute(tag, "id") === id)!;
    return [
      label,
      attribute(input, "name"),
      attribute(input, "type"),
      attribute(input, "autoComplete"),
    ];
  });

const submitNames = (markup: string) =>
  [...markup.matchAll(/<button[^>]*type="submit"[^>]*>([^<]*)<\/button>/g)].map(
    (match) => match[1],
  );

describe("the pages outside the shell", () => {
  it.each([
    {
      name: "login",
      Page: LoginPage,
      state: { hasOwner: true },
      title: "Sign in",
      fields: [["Password", "password", "password", "current-password"]],
      submit: "Sign in",
    },
    {
      name: "login in French",
      Page: LoginPage,
      state: { hasOwner: true, locale: "fr" as const },
      title: "Connexion",
      fields: [["Mot de passe", "password", "password", "current-password"]],
      submit: "Se connecter",
    },
    {
      name: "second factor",
      Page: TotpPage,
      state: { hasOwner: true },
      title: "Second factor",
      fields: [["Code", "code", "text", "one-time-code"]],
      submit: "Verify",
    },
    {
      name: "setup",
      Page: SetupPage,
      state: { hasOwner: false },
      title: "Create your account",
      fields: [
        ["Setup token", "token", "password", "off"],
        ["Password", "password", "password", "new-password"],
        ["Confirm the password", "confirm", "password", "new-password"],
      ],
      submit: "Create the account",
    },
  ])("$name: logo, one h1, its fields and its submit button", async (page) => {
    const markup = await render(page.Page, page.state);

    expect(markup.match(/<main/g)).toHaveLength(1);
    expect(markup).toMatch(/<svg[^>]*role="img" aria-label="Demain"/);
    expect(h1s(markup)).toEqual([page.title]);
    expect(fieldsOf(markup)).toEqual(page.fields);
    expect(submitNames(markup)).toEqual([page.submit]);
    expect(markup).not.toContain("style=");
  });

  it("setup without a configured token: the card explains it and has no form", async () => {
    const markup = await render(SetupPage, { hasOwner: false, token: "" });

    expect(h1s(markup)).toEqual(["Create your account"]);
    expect(markup).toContain("No setup token is configured.");
    expect(markup).not.toContain("<form");
  });
});
