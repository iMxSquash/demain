import { describe, expect, it } from "vitest";

import { hasPageFade } from "../../src/app/page-fade";

describe("hasPageFade", () => {
  it("leaves Home and Overview still", () => {
    expect(hasPageFade("/")).toBe(false);
    expect(hasPageFade("/dashboard")).toBe(false);
  });

  it("fades every other page in", () => {
    for (const path of [
      "/calendar",
      "/planned/due",
      "/settings",
      "/dashboardx",
      "/accounts/3/edit",
    ]) {
      expect(hasPageFade(path)).toBe(true);
    }
  });
});
