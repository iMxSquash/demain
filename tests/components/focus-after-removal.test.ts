import { describe, expect, it } from "vitest";

import { removalTarget } from "../../src/components/focus-after-removal";

describe("removalTarget", () => {
  it.each([
    ["no row left", ["a", "b"], ["a", "b", "c"], null],
    ["the first row left", ["a", "b", "c"], ["b", "c"], { next: "b" }],
    ["a middle row left", ["a", "b", "c"], ["a", "c"], { next: "c" }],
    ["the last row left", ["a", "b"], ["a"], { next: null }],
    ["the only row left", ["a"], [], { next: null }],
    ["two rows left together", ["a", "b", "c"], ["c"], { next: "c" }],
  ])("%s", (_case, previous, current, expected) => {
    expect(removalTarget(previous, current)).toEqual(expected);
  });
});
