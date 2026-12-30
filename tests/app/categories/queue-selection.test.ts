import { describe, expect, it } from "vitest";

import { readSelection, toggleAll, toggleRow } from "../../../src/app/categories/queue-selection";

const QUEUE = [7, 3, 9];

describe("queue selection", () => {
  it.each([
    ["nothing", [], [], false],
    ["some rows, in the order of the queue", [9, 7], [7, 9], "mixed"],
    ["every row", [3, 7, 9], [7, 3, 9], true],
    ["a row that left the queue, not counted", [3, 5], [3], "mixed"],
    ["only rows that left the queue", [5], [], false],
  ] as const)("reads %s", (_case, selected, ids, checked) => {
    expect(readSelection(new Set(selected), QUEUE)).toEqual({ ids, checked });
  });

  it("has nothing selected in an empty queue", () => {
    expect(readSelection(new Set([5]), [])).toEqual({ ids: [], checked: false });
  });

  it("toggles one row without changing the set it was given", () => {
    const selected = new Set([7]);

    expect(toggleRow(selected, 3)).toEqual(new Set([7, 3]));
    expect(toggleRow(selected, 7)).toEqual(new Set());
    expect(selected).toEqual(new Set([7]));
  });

  it("selects everything from nothing and from a part, and nothing from everything", () => {
    expect(toggleAll(new Set(), QUEUE)).toEqual(new Set(QUEUE));
    expect(toggleAll(new Set([3]), QUEUE)).toEqual(new Set(QUEUE));
    expect(toggleAll(new Set(QUEUE), QUEUE)).toEqual(new Set());
  });
});
