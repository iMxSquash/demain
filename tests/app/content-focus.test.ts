import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT_ID, focusContentIfLost } from "../../src/app/content-focus";

/** A page whose focus is on the body (lost) or on another control when the next frame comes. */
function stubPage(isFocusLost: boolean) {
  const focus = vi.fn();
  const body = {};
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => callback());
  vi.stubGlobal("document", {
    body,
    activeElement: isFocusLost ? body : {},
    getElementById: (id: string) => (id === CONTENT_ID ? { focus } : null),
  });
  return focus;
}

describe("the focus of a control that left the page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the content, without a scroll, when nothing else took it", () => {
    const focus = stubPage(true);

    focusContentIfLost();

    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  });

  it("stays where it is when another control already has it", () => {
    const focus = stubPage(false);

    focusContentIfLost();

    expect(focus).not.toHaveBeenCalled();
  });
});
