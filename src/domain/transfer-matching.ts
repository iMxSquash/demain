/**
 * Recognizes the two sides of one transfer in the statements of two accounts, by the bank reference
 * when there is one, always with the amount and the date. Pure functions: no database, no clock.
 * See DOMAIN, "Importing files".
 */

import { daysBetween } from "./calendar-date";
import type { PaymentMode } from "./transaction";

/** Days that may separate the two sides of one transfer. */
export const MAX_TRANSFER_DELAY_DAYS = 3;

/** One side of a possible transfer, on one account. */
export interface TransferSide {
  id: number;
  accountId: number;
  currency: string;
  date: string;
  /** Signed, in minor units. */
  amount: number;
  reference: string | null;
  paymentMode: PaymentMode | null;
}

export type TransferCertainty = "certain" | "possible";

export interface TransferMatch<T extends TransferSide> {
  rowId: number;
  certainty: TransferCertainty;
  /** The movements of the other accounts that may be the other side, the closest date first. */
  candidates: T[];
  /** The one to link without asking; null when the user has to choose. */
  proposed: T | null;
}

const canBeTransfer = ({ paymentMode }: TransferSide) =>
  paymentMode !== "card" && paymentMode !== "direct_debit";

const daysApart = (a: TransferSide, b: TransferSide) => Math.abs(daysBetween(a.date, b.date));

function compareReferenceAndDate(a: TransferSide, b: TransferSide): TransferCertainty | null {
  if (a.reference === null || b.reference === null) return a.date === b.date ? "possible" : null;
  return a.reference === b.reference && daysApart(a, b) <= MAX_TRANSFER_DELAY_DAYS
    ? "certain"
    : null;
}

/** Whether two movements are the two sides of one transfer; null when they are not. */
export function transferCertainty(a: TransferSide, b: TransferSide): TransferCertainty | null {
  return a.amount === -b.amount &&
    a.accountId !== b.accountId &&
    a.currency === b.currency &&
    canBeTransfer(a) &&
    canBeTransfer(b)
    ? compareReferenceAndDate(a, b)
    : null;
}

/** The stored movements that may be the other side of each row; a row without any is left out. */
export function findTransferMatches<T extends TransferSide>(
  rows: readonly TransferSide[],
  stored: readonly T[],
): TransferMatch<T>[] {
  const candidatesOf = (row: TransferSide, certainty: TransferCertainty) =>
    stored
      .filter((movement) => transferCertainty(row, movement) === certainty)
      .toSorted((a, b) => daysApart(row, a) - daysApart(row, b));

  const withCertain = rows.map((row) => ({ row, certain: candidatesOf(row, "certain") }));
  const rowsPerMovement = new Map<number, number>();
  for (const { id } of withCertain.flatMap(({ certain }) => certain)) {
    rowsPerMovement.set(id, (rowsPerMovement.get(id) ?? 0) + 1);
  }

  return withCertain.flatMap(({ row, certain }): TransferMatch<T>[] => {
    const [only, ...others] = certain;
    if (only !== undefined) {
      const isAlone = others.length === 0 && rowsPerMovement.get(only.id) === 1;
      return [
        {
          rowId: row.id,
          certainty: "certain",
          candidates: certain,
          proposed: isAlone ? only : null,
        },
      ];
    }
    const possible = candidatesOf(row, "possible").filter(({ id }) => !rowsPerMovement.has(id));
    return possible.length === 0
      ? []
      : [{ rowId: row.id, certainty: "possible", candidates: possible, proposed: null }];
  });
}

/**
 * The rows whose transfer the import of another account already recorded, by id: both are the same
 * side, on one account. A leg answers for one row only, the reference first, then the closest date.
 */
export function findRecordedSides(
  rows: readonly TransferSide[],
  legs: readonly TransferSide[],
): Set<number> {
  const pairs = rows.filter(canBeTransfer).flatMap((row) =>
    legs
      .filter((leg) => leg.accountId === row.accountId && leg.amount === row.amount)
      .map((leg) => ({
        row,
        leg,
        certainty: compareReferenceAndDate(row, leg),
      })),
  );
  const byStrength = (["certain", "possible"] as const).flatMap((certainty) =>
    pairs
      .filter((pair) => pair.certainty === certainty)
      .toSorted((a, b) => daysApart(a.row, a.leg) - daysApart(b.row, b.leg)),
  );
  const found = new Set<number>();
  const usedLegs = new Set<number>();
  for (const { row, leg } of byStrength) {
    if (found.has(row.id) || usedLegs.has(leg.id)) continue;
    found.add(row.id);
    usedLegs.add(leg.id);
  }
  return found;
}
