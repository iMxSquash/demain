import { describe, expect, it } from "vitest";

import manifest from "../../src/app/manifest";

describe("manifest", () => {
  it("paints the splash screen and the title bar with the light Brume ground", () => {
    // --color-bg, light: oklch(0.962 0.004 286) is #f2f2f5 in sRGB.
    expect(manifest()).toMatchObject({ background_color: "#f2f2f5", theme_color: "#f2f2f5" });
  });
});
