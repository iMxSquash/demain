/**
 * Savings movements of an import, planned as transfers along the overflow
 * chain. Pure functions: no database, no clock. See DOMAIN, section Reading
 * any CSV file, and ADR-013 and ADR-016.
 */

import { isCalendarDate, type AccountKind } from "./account";
import type { FilePlan } from "./import-review";
import { messageRef, type MessageRef } from "./message";
import {
  routeAlongOverflowChain,
  withdrawAlongOverflowChain,
  withoutMovements,
  type AccountMovement,
  type AccountRef,
  type OverflowAccount,
  type Placement,
} from "./overflow";

/** A savings row of an import, seen from the account that receives the file. */
export interface SavingsMovement<Id extends AccountRef = number> {
  /** Position in the rows of the file: the plan points back to it. */
  index: number;
  /** YYYY-MM-DD. */
  date: string;
  /**
   * Signed integer in minor units, as on the account that receives the file:
   * negative is a deposit to savings, positive a withdrawal from it.
   */
  amount: number;
  savingsAccountId: Id;
  /** The account that receives the file: a withdrawal cannot be taken from it. */
  receivingAccountId: Id;
}

export type SavingsTransfer<Id extends AccountRef = number> =
  | {
      kind: "deposit";
      index: number;
      date: string;
      /** Part of the deposit received by each account of the chain. */
      placements: Placement<Id>[];
      /** Part that fits nowhere along the chain; also reported in `issues`. */
      unplaced: number;
      /** Last account of the chain, where `unplaced` stops. */
      stoppedAt: Id;
    }
  | {
      kind: "withdrawal";
      index: number;
      date: string;
      /** Part taken from each account, in the order it is taken. */
      placements: Placement<Id>[];
    };

/** What the check of a savings account needs to know about it. */
export interface SavingsAccountCandidate {
  id: number;
  kind: AccountKind;
  archived: boolean;
  currency: string;
}

/**
 * Why an account cannot be the savings account of a file, or null when it can.
 * Currencies are left to the ledger, which refuses a transfer across two.
 * `candidate` is undefined when the id names no stored account.
 */
export function checkSavingsAccount(
  receivingAccountId: number,
  candidate: SavingsAccountCandidate | undefined,
): MessageRef | null {
  if (candidate === undefined) return messageRef("importSavingsAccountUnknown");
  if (candidate.archived) return messageRef("importSavingsAccountArchived");
  if (candidate.kind !== "savings") return messageRef("importSavingsAccountNotSavings");
  if (candidate.id === receivingAccountId) {
    return messageRef("importSavingsAccountSameAsAccount");
  }
  return null;
}

/** An account as the choice of a savings account sees it. */
export interface SavingsAccountChoice extends SavingsAccountCandidate {
  overflowAccountId: number | null;
}

/** The account that receives the file: the only two facts a savings account is compared with. */
export interface ReceivingAccount {
  id: number;
  currency: string;
}

/**
 * Whether the user may pick the account as the savings account of a file: an
 * active savings account of the currency of the file, other than the account
 * that receives it.
 */
export function isSelectableSavingsAccount(
  receiving: ReceivingAccount,
  candidate: SavingsAccountChoice,
): boolean {
  return (
    candidate.currency === receiving.currency &&
    checkSavingsAccount(receiving.id, candidate) === null
  );
}

/**
 * The savings account offered when the user chose none: the head of the
 * overflow chain, the selectable account that no active account overflows to.
 * Offered only when there is exactly one, since a guess between two heads would
 * put the money in the wrong place. Archived accounts do not count as
 * referrers (DOMAIN, protection of the chain).
 */
export function defaultSavingsAccountId(
  accounts: readonly SavingsAccountChoice[],
  receiving: ReceivingAccount,
): number | null {
  const targets = new Set(
    accounts.flatMap((account) =>
      account.archived || account.overflowAccountId === null ? [] : [account.overflowAccountId],
    ),
  );
  const heads = accounts.filter(
    (account) => isSelectableSavingsAccount(receiving, account) && !targets.has(account.id),
  );
  const [head] = heads;
  return heads.length === 1 && head !== undefined ? head.id : null;
}

/** What the user has to look at: nothing is dropped without one of these. */
export type SavingsPlanIssue =
  | { kind: "savingsAmountInvalid"; index: number }
  | { kind: "savingsUnplaced"; index: number; amount: number }
  | { kind: "overflowChainCycle" };

export interface SavingsPlan<Id extends AccountRef = number> {
  transfers: SavingsTransfer<Id>[];
  issues: SavingsPlanIssue[];
  /** The accounts once the transfers are applied: the starting point of the next plan. */
  accounts: OverflowAccount<Id>[];
}

// ISO dates sort as text; the sort is stable, so rows of one day keep the file order.
export function compareDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isValidAmount(amount: number): boolean {
  return Number.isSafeInteger(amount) && amount !== 0;
}

function moveBalance<Id extends AccountRef>(
  accounts: readonly OverflowAccount<Id>[],
  accountId: Id,
  amount: number,
): void {
  const account = accounts.find(({ id }) => id === accountId);
  if (account !== undefined) account.balance += amount;
}

/**
 * Plans the movements in date order, each one from the balances left by the
 * previous one: a deposit fills the first account up to its ceiling and the
 * rest goes down the chain, and a withdrawal takes from the end of the chain
 * first, then from the account chosen, whatever it holds. The balances of the accounts given are not modified. A loop in the
 * chain spoils every deposit, so it plans nothing.
 */
export function planSavingsTransfers<Id extends AccountRef = number>(
  movements: readonly SavingsMovement<Id>[],
  accounts: readonly OverflowAccount<Id>[],
): SavingsPlan<Id> {
  const running = accounts.map((account) => ({ ...account }));
  const transfers: SavingsTransfer<Id>[] = [];
  const issues: SavingsPlanIssue[] = [];

  const chronological = [...movements].sort((a, b) => compareDates(a.date, b.date));

  // Every invalid amount is reported, even when a loop later stops the placement.
  const valid = chronological.filter((movement) => {
    if (isValidAmount(movement.amount)) return true;
    issues.push({ kind: "savingsAmountInvalid", index: movement.index });
    return false;
  });

  for (const { index, date, amount, savingsAccountId, receivingAccountId } of valid) {
    if (amount > 0) {
      const placements = withdrawAlongOverflowChain(
        amount,
        savingsAccountId,
        // The account of the file may be in the chain: it cannot give the money it receives.
        running.map((account) =>
          account.id === receivingAccountId ? { ...account, balance: 0 } : account,
        ),
      );
      for (const placement of placements)
        moveBalance(running, placement.accountId, -placement.amount);
      transfers.push({ kind: "withdrawal", index, date, placements });
      continue;
    }

    const routing = routeAlongOverflowChain(-amount, savingsAccountId, running);
    // The chain does not depend on the balances: one loop spoils every deposit.
    if (routing.status !== "ok") {
      return {
        transfers: [],
        issues: [...issues, { kind: "overflowChainCycle" }],
        accounts: accounts.map((account) => ({ ...account })),
      };
    }
    for (const placement of routing.placements) {
      moveBalance(running, placement.accountId, placement.amount);
    }
    transfers.push({
      kind: "deposit",
      index,
      date,
      placements: routing.placements,
      unplaced: routing.unplaced,
      stoppedAt: routing.stoppedAt,
    });
    if (routing.unplaced > 0) {
      issues.push({ kind: "savingsUnplaced", index, amount: routing.unplaced });
    }
  }
  return { transfers, issues, accounts: running };
}

/**
 * The earliest date of the rows of a file, which is where the file sits in the
 * order of the import. A date that is not a calendar date is skipped; null when
 * none is left.
 */
export function firstMovementDate(dates: readonly string[]): string | null {
  const valid = dates.filter(isCalendarDate);
  if (valid.length === 0) return null;
  return valid.reduce((first, date) => (compareDates(date, first) < 0 ? date : first));
}

/** The latest date of the rows of a file; null when none is a calendar date. */
export function lastMovementDate(dates: readonly string[]): string | null {
  const valid = dates.filter(isCalendarDate);
  if (valid.length === 0) return null;
  return valid.reduce((last, date) => (compareDates(date, last) > 0 ? date : last));
}

export interface DatedFile {
  /** Date of the first movement of the file; null when it has none. */
  firstDate: string | null;
}

/**
 * Files in the order they are recorded: by first date, a file with no date
 * last, files that tie keeping the order they were given in.
 */
export function orderFilesByDate<T extends DatedFile>(files: readonly T[]): T[] {
  return [...files].sort((a, b) => {
    if (a.firstDate === null || b.firstDate === null) {
      return Number(a.firstDate === null) - Number(b.firstDate === null);
    }
    return compareDates(a.firstDate, b.firstDate);
  });
}

/**
 * Plans each file in date order, on the balances the previous file leaves, less what the file
 * removes when it is recorded (the entries it replaces), as the import does.
 */
export function planFilesInDateOrder<
  Id extends AccountRef,
  T extends DatedFile & {
    movements: readonly SavingsMovement<Id>[];
    removed?: readonly AccountMovement<Id>[];
  },
>(
  files: readonly T[],
  accounts: readonly OverflowAccount<Id>[],
): { file: T; plan: SavingsPlan<Id> }[] {
  let current = accounts;
  return orderFilesByDate(files).map((file) => {
    const plan = planSavingsTransfers(
      file.movements,
      withoutMovements(current, file.removed ?? []),
    );
    current = plan.accounts;
    return { file, plan };
  });
}

/**
 * The accounts that the planned parts of the savings rows touch and that have their own imported
 * statements: the same movements may then be counted twice.
 */
export function savingsAccountsWithStatements(
  plans: readonly Pick<FilePlan, "splits">[],
  accountsWithImports: readonly number[],
): number[] {
  const touched = new Set(
    plans.flatMap(({ splits }) =>
      [...splits.values()].flatMap((segments) => segments.map(({ accountId }) => accountId)),
    ),
  );
  return accountsWithImports.filter((id) => touched.has(id));
}
