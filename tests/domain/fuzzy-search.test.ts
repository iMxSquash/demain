import { describe, expect, it } from "vitest";

import { fuzzySearch } from "../../src/domain/fuzzy-search";

const LABELS = [
  "CARREFOUR MARKET",
  "Épargne mensuelle",
  "SNCF Connect",
  "Loyer décembre",
  "Foyer rural",
  "Pharmacie du Marché",
  "EDF 2026",
  "VIR SEPA 4502",
];

const search = (query: string, labels: readonly string[] = LABELS) =>
  fuzzySearch(labels, query, (label) => label);

describe("fuzzySearch without a typo", () => {
  it("keeps everything for a query without a letter or a digit", () => {
    for (const query of ["", "   ", " - "]) {
      expect(search(query)).toEqual({ matches: LABELS, isExact: true });
    }
  });

  it("ignores case and accents, both ways", () => {
    expect(search("epargne").matches).toEqual(["Épargne mensuelle"]);
    expect(search("LOYER DÉCEMBRE").matches).toEqual(["Loyer décembre"]);
  });

  it("finds the middle of a word", () => {
    expect(search("refour").matches).toEqual(["CARREFOUR MARKET"]);
  });

  it("asks for every word, in any order", () => {
    expect(search("market carrefour").matches).toEqual(["CARREFOUR MARKET"]);
    expect(search("market sncf").matches).toEqual([]);
  });

  it("leaves the near words out as soon as one label holds the query", () => {
    // "Foyer" is one letter away from "loyer".
    expect(search("loyer")).toEqual({ matches: ["Loyer décembre"], isExact: true });
  });
});

describe("fuzzySearch with typos", () => {
  it.each([
    ["carefour", "CARREFOUR MARKET", "a missing letter"],
    ["carrrefour", "CARREFOUR MARKET", "a letter too many"],
    ["pharmcaie", "Pharmacie du Marché", "two swapped letters"],
    ["epragne", "Épargne mensuelle", "a swap, without the accent"],
    ["mensuele", "Épargne mensuelle", "the end of a label"],
  ])("finds %s in %s (%s)", (query, label) => {
    expect(search(query)).toEqual({ matches: [label], isExact: false });
  });

  it("tolerates a typo in a word still being typed", () => {
    expect(search("carefo").matches).toEqual(["CARREFOUR MARKET"]);
  });

  it("allows one typo from 4 letters and two from 8", () => {
    expect(search("edg").matches).toEqual([]);
    expect(search("sncv").matches).toEqual(["SNCF Connect"]);
    expect(search("mensyele").matches).toEqual(["Épargne mensuelle"]);
    expect(search("loyyyer").matches).toEqual([]);
  });

  it("asks for the exact digits: a number is never a near one", () => {
    expect(search("4503").matches).toEqual([]);
    expect(search("2025").matches).toEqual([]);
  });

  it("mixes an exact word and a near one", () => {
    expect(search("vir sepq").matches).toEqual(["VIR SEPA 4502"]);
  });

  it("finds nothing in an empty text", () => {
    expect(search("loyer", [""]).matches).toEqual([]);
  });
});
