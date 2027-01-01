import { describe, expect, it, vi } from "vitest";

import { callbackAddressOf, readCallbackAddress } from "../../../src/app/bank/public-address";

const received = vi.hoisted(() => ({ headers: {} as Record<string, string> }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(received.headers) }));

describe("the address Enable Banking sends the user back to", () => {
  it("is the public one behind a proxy that ends https", () => {
    expect(callbackAddressOf("https", "demain.example.com")).toEqual({
      kind: "https",
      url: "https://demain.example.com/bank/callback",
    });
  });

  it("follows the first of several values, the one the browser used", () => {
    expect(callbackAddressOf("https, http", "demain.example.com:8443")).toEqual({
      kind: "https",
      url: "https://demain.example.com:8443/bank/callback",
    });
    expect(callbackAddressOf("http, https", "demain.example.com")).toEqual({ kind: "blocked" });
  });

  it.each([
    ["localhost:3000", "https://localhost:3000/bank/callback"],
    ["127.0.0.1:3100", "https://localhost:3100/bank/callback"],
    ["[::1]:3000", "https://localhost:3000/bank/callback"],
    ["localhost", "https://localhost/bank/callback"],
  ])("is written for localhost on %s", (host, url) => {
    expect(callbackAddressOf("http", host)).toEqual({ kind: "localhost", url });
    expect(callbackAddressOf(null, host)).toEqual({ kind: "localhost", url });
  });

  it.each(["192.168.1.20:3000", "demain.example.com", "localhost.example.com", "not a host"])(
    "is blocked on http://%s",
    (host) => {
      expect(callbackAddressOf("http", host)).toEqual({ kind: "blocked" });
    },
  );

  it("is blocked without a host", () => {
    expect(callbackAddressOf("https", null)).toEqual({ kind: "blocked" });
  });

  it("is read from the headers of the request", async () => {
    received.headers = { "x-forwarded-proto": "https", host: "demain.example.com" };

    expect(await readCallbackAddress()).toEqual({
      kind: "https",
      url: "https://demain.example.com/bank/callback",
    });
  });
});
