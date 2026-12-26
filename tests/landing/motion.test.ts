import { describe, expect, it } from "vitest";

// The landing page is plain JavaScript served as is, outside the TypeScript project.
const { between } = await import(new URL("../../landing/motion.js", import.meta.url).href);

describe("between", () => {
  const from = "M8 120.5H24V-40";
  const to = "M8 60.5H24V40";

  it("starts from the first path and ends on the second", () => {
    expect(between(from, to, 0)).toBe(from);
    expect(between(from, to, 1)).toBe(to);
  });

  it("moves every number and keeps the commands", () => {
    expect(between(from, to, 0.5)).toBe("M8 90.5H24V0");
  });

  it("reads the exponents of very small numbers", () => {
    expect(between("translate(1e-7 10)", "translate(0 20)", 0.5)).toBe("translate(5e-8 15)");
  });
});
