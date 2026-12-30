import { describe, expect, it } from "vitest";

import { categoryOptionsOf } from "../../src/app/entity-options";

describe("categoryOptionsOf", () => {
  const categories = [
    { id: 1, name: "Housing", archived: false },
    { id: 2, name: "Old hobby", archived: true },
    { id: 3, name: "Old gym", archived: true },
  ];
  const archivedName = (name: string) => `${name} (archived)`;

  it("offers the active categories and no archived one", () => {
    expect(categoryOptionsOf(categories, null, archivedName)).toEqual([{ id: 1, name: "Housing" }]);
  });

  it("keeps the archived category the item already has, worded as archived", () => {
    expect(categoryOptionsOf(categories, 2, archivedName)).toEqual([
      { id: 1, name: "Housing" },
      { id: 2, name: "Old hobby (archived)" },
    ]);
  });

  it("keeps the archived account a rule already has, and not the other archived one", () => {
    const accounts = [
      { id: 4, name: "Current", currency: "EUR", archived: false },
      { id: 5, name: "Closed", currency: "EUR", archived: true },
      { id: 6, name: "Old savings", currency: "EUR", archived: true },
    ];

    expect(categoryOptionsOf(accounts, 5, archivedName)).toEqual([
      { id: 4, name: "Current" },
      { id: 5, name: "Closed (archived)" },
    ]);
  });
});
