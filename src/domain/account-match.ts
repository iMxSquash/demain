/**
 * Which account of Demain a statement belongs to, and whether it is the one that receives it. Also
 * loaded by the browser: nothing here may import a Node module. Pure functions: no database, no
 * clock.
 */

import { foldAccents } from "./fold-accents";

/** What the browser knows of the account of a file. */
export interface StatementAccount {
  /** SHA-256 of the canonical number, in hexadecimal. */
  fingerprint: string;
  title: string | null;
}

/** The account that last received the statements of a number: one entry per number. */
export interface KnownStatementAccount {
  fingerprint: string;
  accountId: number;
}

export interface ActiveAccount {
  id: number;
  name: string;
  kind: string;
}

/** What banks call a checking account, as `wordsOf` writes it. */
const CHECKING_TITLES = [
  "compte de particulier",
  "compte courant",
  "compte cheque",
  "compte de depot",
  "current account",
  "checking account",
];

/** The words of a text: no accent, no case, and a space for everything else. */
const wordsOf = (text: string): string =>
  foldAccents(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function findByTitle(title: string, accounts: readonly ActiveAccount[]): number | null {
  const words = wordsOf(title);
  const named = accounts
    .map(({ id, name }) => ({ id, name: wordsOf(name) }))
    .filter(({ name }) => name !== "" && ` ${words} `.includes(` ${name} `))
    .toSorted((a, b) => b.name.length - a.name.length);
  const [longest, second] = named;
  if (longest !== undefined) return longest.name.length === second?.name.length ? null : longest.id;

  if (!CHECKING_TITLES.some((checking) => words.includes(checking))) return null;
  const [checking, ...others] = accounts.filter(({ kind }) => kind === "checking");
  return checking === undefined || others.length > 0 ? null : checking.id;
}

/**
 * The account a statement belongs to: by its number, else by the name in its title, else the only
 * checking account when the title says it is one. Null rather than a guess. `accounts` are the
 * active ones.
 */
export function findAccountOf(
  { fingerprint, title }: StatementAccount,
  accounts: readonly ActiveAccount[],
  known: readonly KnownStatementAccount[],
): number | null {
  const byNumber = known.find((entry) => entry.fingerprint === fingerprint)?.accountId;
  if (byNumber !== undefined && accounts.some(({ id }) => id === byNumber)) return byNumber;
  return title === null ? null : findByTitle(title, accounts);
}

export interface AccountMismatch {
  /** Positions of the files in the review. */
  files: number[];
  /** The account they belong to; null when no account of Demain is known for them. */
  accountId: number | null;
}

/**
 * The files still to import that belong to another account than the receiving one. One entry per
 * account found, the unknown one last. Empty when everything agrees.
 */
export function findAccountMismatches(
  files: readonly { account: StatementAccount | null; isToImport: boolean }[],
  receivingAccountId: number,
  accounts: readonly ActiveAccount[],
  known: readonly KnownStatementAccount[],
): AccountMismatch[] {
  const statements = files.flatMap(({ account, isToImport }, index) =>
    account !== null && isToImport
      ? [{ index, account, accountId: findAccountOf(account, accounts, known) }]
      : [],
  );
  // A PDF names its account where the CSV of the same number does not: they belong together.
  const byNumber = new Map(
    statements.flatMap(({ account, accountId }) =>
      accountId === null ? [] : [[account.fingerprint, accountId] as const],
    ),
  );
  const found = statements.map(({ index, account, accountId }) => ({
    index,
    fingerprint: account.fingerprint,
    accountId: accountId ?? byNumber.get(account.fingerprint) ?? null,
  }));

  const elsewhere = found.filter(
    ({ accountId }) => accountId !== null && accountId !== receivingAccountId,
  );
  const mismatches: AccountMismatch[] = [
    ...Map.groupBy(elsewhere, ({ accountId }) => accountId),
  ].map(([accountId, group]) => ({ files: group.map(({ index }) => index), accountId }));

  const unknown = found.filter(({ accountId }) => accountId === null);
  const isReceivingKnown =
    known.some(({ accountId }) => accountId === receivingAccountId) ||
    found.some(({ accountId }) => accountId === receivingAccountId);
  const unknownNumbers = new Set(unknown.map(({ fingerprint }) => fingerprint));
  // The first import of one unknown number is normal: it is how the number becomes known.
  if (unknown.length > 0 && (isReceivingKnown || unknownNumbers.size > 1)) {
    mismatches.push({ files: unknown.map(({ index }) => index), accountId: null });
  }
  return mismatches;
}
