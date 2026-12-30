import { describe, expect, it } from "vitest";

import {
  findAccountMismatches,
  findAccountOf,
  type StatementAccount,
} from "../../src/domain/account-match";

const MAIN = { id: 1, name: "Main", kind: "checking" };
const SAVINGS = { id: 2, name: "Livret A", kind: "savings" };
const ACCOUNTS = [MAIN, SAVINGS];

const statement = (fingerprint: string, title: string | null = null): StatementAccount => ({
  fingerprint,
  title,
});
const named = (name: string, id = 9) => ({ id, name, kind: "savings" });

describe("findAccountOf", () => {
  it("finds the account by its number before its name", () => {
    const known = [{ fingerprint: "a", accountId: MAIN.id }];

    expect(findAccountOf(statement("a", "LIVRET A"), ACCOUNTS, known)).toBe(MAIN.id);
    expect(findAccountOf(statement("b", "LIVRET A"), ACCOUNTS, known)).toBe(SAVINGS.id);
  });

  it("ignores a number known for an account that is not active any more", () => {
    const known = [{ fingerprint: "a", accountId: 7 }];

    expect(findAccountOf(statement("a"), ACCOUNTS, known)).toBeNull();
    expect(findAccountOf(statement("a", "Livret A"), ACCOUNTS, known)).toBe(SAVINGS.id);
  });

  it.each([
    ["LIVRET A", "Livret A", true],
    ["Relevé : livret-a (euros)", "Livret A", true],
    ["COMPTE EPARGNE", "Épargne", true],
    ["LIVRET ABC", "Livret A", false],
    ["LIVRET", "Livret A", false],
    // Nothing is left of the name to compare.
    ["LIVRET A", "€", false],
  ])("in the title %j, finds the account %j: %s", (title, name, isFound) => {
    expect(findAccountOf(statement("a", title), [named(name)], [])).toBe(isFound ? 9 : null);
  });

  it("prefers the longest name, and does not choose between two of the same length", () => {
    const title = "LIVRET A JEUNE";

    expect(
      findAccountOf(statement("a", title), [named("Livret A", 3), named("Livret A jeune", 4)], []),
    ).toBe(4);
    expect(
      findAccountOf(statement("a", title), [named("Livret A", 3), named("LIVRET-A", 4)], []),
    ).toBeNull();
  });

  it.each([
    "Compte de particulier",
    "COMPTE COURANT",
    "Compte chèques",
    "Compte de dépôt",
    "Current account",
    "Checking account",
  ])("takes the only checking account for the title %j", (title) => {
    expect(findAccountOf(statement("a", title), ACCOUNTS, [])).toBe(MAIN.id);
    expect(
      findAccountOf(statement("a", title), [...ACCOUNTS, { ...MAIN, id: 3, name: "Joint" }], []),
    ).toBeNull();
  });

  it("answers nothing without a known number or a title it recognizes", () => {
    expect(findAccountOf(statement("a"), ACCOUNTS, [])).toBeNull();
    expect(findAccountOf(statement("a", "RELEVÉ DE COMPTE"), ACCOUNTS, [])).toBeNull();
  });
});

describe("findAccountMismatches", () => {
  const file = (account: StatementAccount | null, isToImport = true) => ({ account, isToImport });
  const check = (
    files: Parameters<typeof findAccountMismatches>[0],
    known: Parameters<typeof findAccountMismatches>[3] = [],
  ) => findAccountMismatches(files, MAIN.id, ACCOUNTS, known);

  it("finds nothing to say of files that agree with the account, or give no number", () => {
    const known = [{ fingerprint: "main", accountId: MAIN.id }];

    expect(check([])).toEqual([]);
    expect(check([file(null), file(statement("main"))], known)).toEqual([]);
  });

  it("reports the files of another account under that account", () => {
    const files = [file(null), file(statement("a", "Livret A")), file(statement("b", "Livret A"))];

    expect(check(files)).toEqual([{ files: [1, 2], accountId: SAVINGS.id }]);
  });

  it("reports an unknown number when the number of the account is known", () => {
    const known = [{ fingerprint: "main", accountId: MAIN.id }];

    expect(check([file(statement("other"))], known)).toEqual([{ files: [0], accountId: null }]);
  });

  it("reports an unknown number when another file belongs to the account", () => {
    const files = [file(statement("a", "Compte courant")), file(statement("b"))];

    expect(check(files)).toEqual([{ files: [1], accountId: null }]);
  });

  it("reports every unknown file when they hold two numbers and nothing else is known", () => {
    const files = [file(statement("a")), file(null), file(statement("b")), file(statement("a"))];

    expect(check(files)).toEqual([{ files: [0, 2, 3], accountId: null }]);
  });

  it("accepts the first import of one unknown number", () => {
    expect(check([file(statement("a")), file(statement("a", "RELEVÉ"))])).toEqual([]);
  });

  it("lists the unknown account last", () => {
    const known = [{ fingerprint: "main", accountId: MAIN.id }];
    const files = [file(statement("x")), file(statement("a", "Livret A"))];

    expect(check(files, known)).toEqual([
      { files: [1], accountId: SAVINGS.id },
      { files: [0], accountId: null },
    ]);
  });

  // A PDF names its account, the CSV of the same account only gives its number.
  it("gives the files of one number the same account", () => {
    const ofMain = [file(statement("a", "Compte courant")), file(statement("a"))];
    const ofSavings = [file(statement("a")), file(statement("a", "Livret A"))];

    expect(check(ofMain)).toEqual([]);
    expect(check(ofSavings)).toEqual([{ files: [0, 1], accountId: SAVINGS.id }]);
  });

  it("forgets a file left out, and what it said of the others", () => {
    const ofSavings = statement("a", "Livret A");

    expect(check([file(ofSavings, false)])).toEqual([]);
    expect(check([file(statement("a"), false), file(statement("b"))])).toEqual([]);
  });
});
