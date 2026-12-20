import { beforeEach, describe, expect, it, vi } from "vitest";

let accept: string | null = null;

vi.mock("next/headers", () => ({
  headers: async () => new Headers(accept === null ? {} : { accept }),
}));

const { isDocumentRequest } = await import("../../src/app/document-request");

describe("isDocumentRequest", () => {
  beforeEach(() => {
    accept = null;
  });

  it("is true for the load of a document", async () => {
    accept = "text/html,application/xhtml+xml";
    expect(await isDocumentRequest()).toBe(true);
  });

  it("is false for a navigation of the app or a request without Accept", async () => {
    accept = "text/x-component";
    expect(await isDocumentRequest()).toBe(false);
    accept = null;
    expect(await isDocumentRequest()).toBe(false);
  });
});
