import { describe, expect, it } from "vitest";

import { findSupportedBank, SUPPORTED_BANKS } from "../../src/domain/bank-registry";

describe("bank registry", () => {
  it("holds Société Générale, under the exact name Enable Banking gives it", () => {
    expect(SUPPORTED_BANKS).toEqual([
      {
        key: "societe-generale",
        name: "Société Générale",
        initials: "SG",
        country: "FR",
        aspspName: "Société Générale",
      },
    ]);
  });

  it("has unique keys, in lower case with hyphens", () => {
    const keys = SUPPORTED_BANKS.map(({ key }) => key);

    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) expect(key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("finds a bank by its key, and gives null for an unknown one", () => {
    expect(findSupportedBank("societe-generale")?.initials).toBe("SG");
    expect(findSupportedBank("Societe-Generale")).toBeNull();
    expect(findSupportedBank("")).toBeNull();
  });
});
