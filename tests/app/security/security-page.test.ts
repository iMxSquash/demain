import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthForm } from "../../../src/app/auth/auth-form";
import { EnrollTotpForm } from "../../../src/app/security/enroll-totp-form";
import SecurityPage from "../../../src/app/security/page";
import { loadMessages } from "../../../src/i18n/message-files";
import { flat, headings } from "../page-text";
import { renderPage } from "../render-page";

const totp = vi.hoisted(() => ({
  isEnabled: false,
  enrolled: null as { backupCodes: string[] } | null,
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useActionState: () => [totp.enrolled, () => undefined, false],
}));

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: async () => undefined }));
vi.mock("../../../src/app/security/actions", () => ({
  enableTotpAction: async () => null,
  disableTotpAction: async () => null,
}));
vi.mock("../../../src/storage/with-database", () => ({ withDatabase: () => totp.isEnabled }));

const render = async () => renderPage(await SecurityPage(), [EnrollTotpForm, AuthForm]);

describe("security page", () => {
  beforeEach(() => {
    totp.isEnabled = false;
    totp.enrolled = null;
  });

  it("holds the two-factor section in one card, under one h1", async () => {
    const html = await render();

    expect(headings(html, 1)).toEqual(["Security"]);
    expect(headings(html, 2)).toEqual(["Two-factor authentication"]);
    expect(html.match(/<section[^>]*data-card/g)).toHaveLength(1);
    expect(html.match(/bg-surface /g)).toHaveLength(1);
  });

  it("enrols with the same key in the link, the text and the hidden field", async () => {
    const html = await render();

    const secret = /<input type="hidden" name="secret" value="([A-Z2-7]{32})"/.exec(html)?.[1];
    expect(secret).toBeDefined();
    expect(html).toContain(`href="otpauth://totp/Demain:owner?secret=${secret}&amp;`);
    expect(flat(html)).toContain(`Or type this key in the app: ${secret}`);
    expect(html).toMatch(/<input[^>]*autoComplete="current-password"[^>]*name="password"/i);
    expect(html).toMatch(/<input[^>]*autoComplete="one-time-code"[^>]*name="code"/i);
  });

  it("shows the backup codes once enrolled, in place of the form", async () => {
    totp.enrolled = { backupCodes: ["synthetic-code-1", "synthetic-code-2"] };

    const html = await render();

    expect(headings(html, 3)).toEqual(["Your backup codes"]);
    expect(flat(html)).toContain("They are not shown again.");
    expect([...html.matchAll(/<li>(.*?)<\/li>/g)].map((match) => match[1])).toEqual(
      totp.enrolled.backupCodes,
    );
    expect(html).not.toContain("<form");
  });

  it("asks for the password to turn it off, under its own heading", async () => {
    totp.isEnabled = true;

    const html = await render();

    expect(headings(html, 3)).toEqual(["Turn off"]);
    expect(html).not.toContain("otpauth:");
    expect(html).toMatch(/<input[^>]*autoComplete="current-password"[^>]*name="password"/i);
  });
});
