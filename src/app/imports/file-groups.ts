import {
  findAccountOf,
  type KnownStatementAccount,
  type StatementAccount,
} from "../../domain/account-match";
import type { ImportAccountOption } from "./import-form-data";

/** The key of the files that give no number: never a fingerprint, which is hexadecimal. */
export const NO_NUMBER = "none";

/** What one file says of its account. */
export interface IdentifiedFile {
  fileName: string;
  status: "ready" | "failed";
  /** Translated; why the file cannot be read when `status` is "failed". */
  message: string;
  /** The account the file is about; null when it gives no number. */
  account: StatementAccount | null;
}

export interface FileGroup {
  /** The fingerprint; `NO_NUMBER` for the files that give none. */
  key: string;
  title: string | null;
  /** Positions among the files chosen. */
  files: number[];
  proposedAccountId: number | null;
}

export type GroupChoice = number | "none";

/** A file that cannot be read says why, and is in no group. */
export function failedIdentifiedFile(fileName: string, message: string): IdentifiedFile {
  return { fileName, status: "failed", message, account: null };
}

/** In the order the files were chosen, the group without a number last. */
export function groupFiles(
  files: readonly IdentifiedFile[],
  accounts: readonly ImportAccountOption[],
  known: readonly KnownStatementAccount[],
): FileGroup[] {
  const readable = files.flatMap(({ status, account }, index) =>
    status === "ready" ? [{ index, account }] : [],
  );
  const byKey = Map.groupBy(readable, ({ account }) => account?.fingerprint ?? NO_NUMBER);
  const groups = [...byKey].map(([key, members]): FileGroup => {
    // A PDF names its account where the CSV of the same number does not.
    const title = members.find(({ account }) => account?.title != null)?.account?.title ?? null;
    return {
      key,
      title,
      files: members.map(({ index }) => index),
      proposedAccountId:
        key === NO_NUMBER ? null : findAccountOf({ fingerprint: key, title }, accounts, known),
    };
  });
  return [
    ...groups.filter(({ key }) => key !== NO_NUMBER),
    ...groups.filter(({ key }) => key === NO_NUMBER),
  ];
}

/** Where a group goes: what the user chose, else the proposal; null while it is to choose. */
export function choiceOf(
  group: FileGroup,
  choices: ReadonlyMap<string, GroupChoice>,
  accounts: readonly ImportAccountOption[],
): GroupChoice | null {
  const chosen = choices.get(group.key);
  // An account archived since it was chosen is to choose again.
  const isKept = chosen === "none" || accounts.some(({ id }) => id === chosen);
  return chosen !== undefined && isKept ? chosen : group.proposedAccountId;
}

export interface ImportStep {
  accountId: number;
  /** Positions among the files chosen. */
  files: number[];
}

/** One step per account that receives files, in the order of the accounts. */
export function importSteps(
  groups: readonly FileGroup[],
  choices: ReadonlyMap<string, GroupChoice>,
  accounts: readonly ImportAccountOption[],
): ImportStep[] {
  return accounts.flatMap(({ id }) => {
    const files = groups
      .filter((group) => choiceOf(group, choices, accounts) === id)
      .flatMap((group) => group.files);
    return files.length === 0 ? [] : [{ accountId: id, files: files.toSorted((a, b) => a - b) }];
  });
}

/** The names with a number after one that comes back: two accounts can print the same title. */
export function distinctNames(names: readonly string[]): string[] {
  const given = new Set<string>();
  return names.map((name) => {
    let distinct = name;
    for (let number = 2; given.has(distinct); number++) distinct = `${name} (${number})`;
    given.add(distinct);
    return distinct;
  });
}
