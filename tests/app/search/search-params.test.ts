import { describe, expect, it } from "vitest";

import { foundOf, isSearching } from "../../../src/app/search/found";
import {
  hrefWith,
  MAX_SEARCH_LENGTH,
  parseChoice,
  parseDateParam,
  parseIdParam,
  parseSearchText,
} from "../../../src/app/search/search-params";

describe("the parameters of a search", () => {
  it("keeps the text as typed, up to a length", () => {
    expect(parseSearchText(" courses ")).toBe(" courses ");
    expect(parseSearchText("a".repeat(500))).toHaveLength(MAX_SEARCH_LENGTH);
  });

  it("accepts a known choice, a record id and a real date", () => {
    expect(parseChoice("income", ["expense", "income"])).toBe("income");
    expect(parseIdParam("12")).toBe("12");
    expect(parseDateParam("2026-02-28")).toBe("2026-02-28");
  });

  it.each([[undefined], ["other"], ["-1"], ["2026-02-30"], [["12", "13"]]])(
    "drops %j where it is not expected",
    (value) => {
      expect(parseChoice(value, ["expense", "income"])).toBe("");
      expect(parseIdParam(value)).toBe("");
      expect(parseDateParam(value)).toBe("");
    },
  );

  it("drops a repeated text", () => {
    expect(parseSearchText(["a", "b"])).toBe("");
  });
});

describe("hrefWith", () => {
  it("writes the values that are set, encoded", () => {
    expect(hrefWith("/transactions", { q: "café & co", type: "", account: "3" })).toBe(
      "/transactions?q=caf%C3%A9+%26+co&account=3",
    );
  });

  it("leaves the path alone without any value", () => {
    expect(hrefWith("/transactions", { q: "", type: "" })).toBe("/transactions");
  });
});

describe("isSearching", () => {
  it("is true from one value, and spaces alone are none", () => {
    expect(isSearching({ q: "", type: "income" })).toBe(true);
    expect(isSearching({ q: "a", type: "" })).toBe(true);
    expect(isSearching({ q: "  ", type: "" })).toBe(false);
  });
});

describe("foundOf", () => {
  it("counts the matches", () => {
    expect(foundOf({ matches: ["a", "b"], isExact: false })).toEqual({ count: 2, isExact: false });
  });
});
