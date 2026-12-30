import { describe, expect, it } from "vitest";

import {
  choiceOf,
  distinctNames,
  groupFiles,
  importSteps,
  NO_NUMBER,
  type GroupChoice,
  type IdentifiedFile,
} from "../../../src/app/imports/file-groups";
import type { ImportAccountOption } from "../../../src/app/imports/import-form-data";

const account = (
  id: number,
  name: string,
  kind: ImportAccountOption["kind"],
): ImportAccountOption => ({
  id,
  name,
  kind,
  currency: "EUR",
  archived: false,
  overflowAccountId: null,
});
const MAIN = account(1, "Main", "checking");
const SAVINGS = account(2, "Livret A", "savings");
const ACCOUNTS = [MAIN, SAVINGS];

const file = (fingerprint: string | null, title: string | null = null): IdentifiedFile => ({
  fileName: "statement.pdf",
  status: "ready",
  message: "",
  account: fingerprint === null ? null : { fingerprint, title },
});
const UNREADABLE: IdentifiedFile = {
  fileName: "fees.pdf",
  status: "failed",
  message: "No table",
  account: null,
};

const choices = (...entries: [string, GroupChoice][]) => new Map(entries);

describe("groupFiles", () => {
  it("puts the PDF and the CSV of one number together, under the title of the PDF", () => {
    expect(groupFiles([file("a"), file("a", "LIVRET A")], ACCOUNTS, [])).toEqual([
      { key: "a", title: "LIVRET A", files: [0, 1], proposedAccountId: SAVINGS.id },
    ]);
  });

  it("puts every file without a number in one group, last, with no account proposed", () => {
    const groups = groupFiles([file(null), file("a", "LIVRET A"), file(null)], ACCOUNTS, []);

    expect(groups.map(({ key, files }) => ({ key, files }))).toEqual([
      { key: "a", files: [1] },
      { key: NO_NUMBER, files: [0, 2] },
    ]);
    expect(groups[1]).toMatchObject({ title: null, proposedAccountId: null });
  });

  it("keeps the groups in the order the files were chosen", () => {
    const files = [file("b"), file("a"), file("b")];

    expect(groupFiles(files, ACCOUNTS, []).map(({ key }) => key)).toEqual(["b", "a"]);
  });

  it("leaves a file that cannot be read out of every group, and the positions as they were", () => {
    expect(groupFiles([UNREADABLE], ACCOUNTS, [])).toEqual([]);
    expect(groupFiles([UNREADABLE, file("a")], ACCOUNTS, [])).toMatchObject([{ files: [1] }]);
  });

  it("proposes the account by number, by name, by kind, or none", () => {
    const files = [
      file("known", "LIVRET A"),
      file("named", "LIVRET A"),
      file("kind", "COMPTE COURANT"),
      file("unknown", "PEL"),
    ];
    const known = [{ fingerprint: "known", accountId: MAIN.id }];

    expect(
      groupFiles(files, ACCOUNTS, known).map(({ proposedAccountId }) => proposedAccountId),
    ).toEqual([MAIN.id, SAVINGS.id, MAIN.id, null]);
  });
});

describe("importSteps", () => {
  const groups = groupFiles(
    [file("s", "LIVRET A"), file("m", "COMPTE COURANT"), file(null), file("s")],
    ACCOUNTS,
    [],
  );

  it("makes one step per account, in the order of the accounts", () => {
    expect(importSteps(groups, choices([NO_NUMBER, "none"]), ACCOUNTS)).toEqual([
      { accountId: MAIN.id, files: [1] },
      { accountId: SAVINGS.id, files: [0, 3] },
    ]);
  });

  it("prefers the choice of the user to the proposal", () => {
    const chosen = choices(["s", MAIN.id], ["m", SAVINGS.id], [NO_NUMBER, "none"]);

    expect(importSteps(groups, chosen, ACCOUNTS)).toEqual([
      { accountId: MAIN.id, files: [0, 3] },
      { accountId: SAVINGS.id, files: [1] },
    ]);
  });

  it("makes one step of two groups on one account, with their files in the order chosen", () => {
    expect(importSteps(groups, choices([NO_NUMBER, SAVINGS.id]), ACCOUNTS)[1]).toEqual({
      accountId: SAVINGS.id,
      files: [0, 2, 3],
    });
  });

  it("makes no step of a group that is not imported, nor of one without a choice", () => {
    expect(importSteps(groups, choices(["s", "none"], ["m", "none"]), ACCOUNTS)).toEqual([]);
  });
});

describe("choiceOf", () => {
  it("is null while nothing is proposed nor chosen", () => {
    const [group] = groupFiles([file(null)], ACCOUNTS, []);

    expect(choiceOf(group!, new Map(), ACCOUNTS)).toBeNull();
    expect(choiceOf(group!, choices([NO_NUMBER, "none"]), ACCOUNTS)).toBe("none");
  });

  it("goes back to the proposal when the account chosen is no longer active", () => {
    const groups = groupFiles([file("m", "COMPTE COURANT"), file(null)], [MAIN], []);
    const chosen = choices(["m", SAVINGS.id], [NO_NUMBER, SAVINGS.id]);

    expect(groups.map((group) => choiceOf(group, chosen, ACCOUNTS))).toEqual([
      SAVINGS.id,
      SAVINGS.id,
    ]);
    expect(groups.map((group) => choiceOf(group, chosen, [MAIN]))).toEqual([MAIN.id, null]);
  });
});

describe("distinctNames", () => {
  it("numbers a name that comes back, so that each group has a name of its own", () => {
    expect(distinctNames(["LIVRET A", "COMPTE", "LIVRET A", "LIVRET A"])).toEqual([
      "LIVRET A",
      "COMPTE",
      "LIVRET A (2)",
      "LIVRET A (3)",
    ]);
  });

  it("skips a number that a title already carries", () => {
    expect(distinctNames(["LIVRET A", "LIVRET A (2)", "LIVRET A"])).toEqual([
      "LIVRET A",
      "LIVRET A (2)",
      "LIVRET A (3)",
    ]);
  });
});
