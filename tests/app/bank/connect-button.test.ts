import { createTranslator } from "next-intl";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PasteAddressForm } from "../../../src/app/bank/paste-address-form";
import { startBank } from "../../../src/app/bank/start-bank";
import { loadMessages } from "../../../src/i18n/message-files";
import { labelsByName, renderPage, textOf } from "../render-page";
import { FAKE_BANK_URL } from "./fake-bank-source";

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  rethrow: vi.fn(),
  headers: {} as Record<string, string>,
}));

vi.mock("../../../src/app/bank/actions", () => ({ startBankConnectionAction: mocks.start }));
vi.mock("next/navigation", () => ({
  notFound: () => undefined,
  unstable_rethrow: mocks.rethrow,
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(mocks.headers) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: "en", messages: loadMessages("en"), namespace }),
}));
vi.mock("../../../src/app/auth/require-request", () => ({ requireRequest: async () => undefined }));
// Only what the page gives it matters here.
vi.mock("../../../src/app/bank/connect-button", () => ({
  ConnectButton: (props: object) => JSON.stringify(props),
}));

const BANK = "societe-generale";

describe("startBank", () => {
  beforeEach(() => {
    mocks.start.mockReset().mockResolvedValue({ status: "redirect", url: FAKE_BANK_URL });
    mocks.rethrow.mockReset();
  });

  it("leaves for the bank, or gives its address to open when Demain is on localhost", async () => {
    expect(await startBank(BANK, false)).toEqual({ kind: "leave", url: FAKE_BANK_URL });
    expect(await startBank(BANK, true)).toEqual({ kind: "open", url: FAKE_BANK_URL });
    expect(mocks.start).toHaveBeenCalledWith(BANK);
  });

  it("goes to the setup in the same tab, on localhost too", async () => {
    mocks.start.mockResolvedValue({ status: "redirect", url: "/bank/setup" });

    expect(await startBank(BANK, true)).toEqual({ kind: "leave", url: "/bank/setup" });
  });

  it("gives the reason of a refusal, and the step that fixes it when there is one", async () => {
    mocks.start.mockResolvedValueOnce({ status: "error", message: "No", setupStep: 4 });
    expect(await startBank(BANK, false)).toEqual({ kind: "failed", message: "No", setupStep: 4 });

    mocks.start.mockResolvedValueOnce({ status: "error", message: "Later" });
    expect(await startBank(BANK, false)).toEqual({
      kind: "failed",
      message: "Later",
      setupStep: null,
    });
  });

  it("says when Demain did not answer, and lets a redirect of Next through", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.start.mockRejectedValue(new Error("offline"));
    expect(await startBank(BANK, false)).toEqual({
      kind: "failed",
      message: null,
      setupStep: null,
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();

    mocks.rethrow.mockImplementation((error: unknown) => {
      throw error;
    });
    await expect(startBank(BANK, false)).rejects.toThrow("offline");
  });
});

describe("on localhost", () => {
  it.each([
    [{ host: "localhost:3000" }, true],
    [{ host: "127.0.0.1:3000" }, true],
    [{ "x-forwarded-proto": "https", host: "demain.example.com" }, false],
    [{ host: "192.168.1.20:3000" }, false],
  ])("for %j, the address of the return is to paste: %s", async (headers, isLocalhost) => {
    mocks.headers = headers as unknown as Record<string, string>;
    const { default: ConsentPage } = await import("../../../src/app/bank/connect/[bank]/page");

    const params = Promise.resolve({ bank: BANK });
    const html = await renderPage(
      await ConsentPage({ params } as Parameters<typeof ConsentPage>[0]),
    );

    expect(html).toContain(`&quot;isLocalhost&quot;:${isLocalhost}`);
  });

  it("asks for the address in a labelled field, and says why", async () => {
    const html = await renderPage(createElement(PasteAddressForm), [PasteAddressForm]);

    expect(textOf(html)).toContain("After your approval, a page that does not open appears");
    expect(textOf(html)).toContain("Finish the connection");
    expect(labelsByName(html)).toEqual({ address: "Address of the page that does not open" });
    const describedBy = /<input[^>]*aria-describedby="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`id="${describedBy}"`);
  });
});
