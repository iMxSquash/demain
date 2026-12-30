import { findAccountOf, type KnownStatementAccount } from "../../domain/account-match";
import type { IdentifiedFile } from "./identify-actions";
import type { ImportAccountOption } from "./import-form-data";

/** The key of the files that give no number: never a fingerprint, which is hexadecimal. */
export const NO_NUMBER = "none";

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
): GroupChoice | null {
  return choices.get(group.key) ?? group.proposedAccountId;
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
      .filter((group) => choiceOf(group, choices) === id)
      .flatMap((group) => group.files);
    return files.length === 0 ? [] : [{ accountId: id, files: files.toSorted((a, b) => a - b) }];
  });
}

/** The names with a number after one that comes back: two accounts can print the same title. */
export function distinctNames(names: readonly string[]): string[] {
  return names.map((name, index) => {
    const before = names.slice(0, index).filter((other) => other === name).length;
    return before === 0 ? name : `${name} (${before + 1})`;
  });
}
