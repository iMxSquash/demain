import { afterEach, describe, expect, it, vi } from "vitest";

import { focusFallbackIfLost } from "../../../src/app/calendar/focus-targets";

const heading = (isRendered: boolean) => ({
  focus: vi.fn(),
  getClientRects: () => (isRendered ? [{}] : []),
});

afterEach(() => vi.unstubAllGlobals());

describe("focus of a row that left the page", () => {
  it("skips the day heading of a page Next keeps hidden and takes the one on screen", () => {
    const hiddenDay = heading(false);
    const month = heading(true);
    const body = {};
    vi.stubGlobal("requestAnimationFrame", (callback: () => void) => callback());
    vi.stubGlobal("document", {
      body,
      activeElement: body,
      querySelectorAll: (selector: string) =>
        selector === "[data-day-heading]" ? [hiddenDay] : [month],
    });

    focusFallbackIfLost();

    expect(hiddenDay.focus).not.toHaveBeenCalled();
    expect(month.focus).toHaveBeenCalledOnce();
  });
});
