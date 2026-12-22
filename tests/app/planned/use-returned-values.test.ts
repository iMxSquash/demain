import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { useReturnedValues } from "../../../src/app/planned/use-returned-values";

/** Keeps each result in turn, as the action would, then shows what the form would show. */
function Form({ results }: { results: (string | undefined)[] }) {
  const { values, resultCount, keepReturned } = useReturnedValues("initial");
  if (resultCount < results.length) keepReturned(results[resultCount]);
  return `${resultCount}: ${values}`;
}

const show = (...results: (string | undefined)[]) =>
  renderToStaticMarkup(createElement(Form, { results }));

describe("useReturnedValues", () => {
  it("starts from the initial values", () => {
    expect(show()).toBe("0: initial");
  });

  it("shows the refused values with a new key", () => {
    expect(show("refused")).toBe("1: refused");
  });

  it("goes back to the initial values after a success, with a new key too", () => {
    expect(show("refused", undefined)).toBe("2: initial");
  });
});
