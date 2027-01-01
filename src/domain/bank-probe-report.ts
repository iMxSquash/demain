/**
 * What a bank really fills in, in a report that can be pasted in a public issue: it holds only
 * counts, booleans, lengths and shapes, never a value received from the bank. Pure functions.
 */

import { applyBalanceSide } from "./amount-syntax.ts";
import { readBankLabel } from "./bank-label.ts";
import type {
  BankDetails,
  BankSourceReason,
  BankTransaction,
  SourceBalance,
} from "./bank-source.ts";
import { daysBetween, SECONDS_PER_DAY } from "./calendar-date.ts";
import { type ImportedRow, normalizeLabel } from "./import-row.ts";
import { parseAmount } from "./money.ts";

export interface ProbedAccount {
  hasFingerprint: boolean;
  currency: string | null;
  label: string | null;
  /** The reason when the fetch failed. */
  transactions: BankTransaction[] | BankSourceReason;
  /** Null when the bank gives no booked balance, the reason when the fetch failed. */
  balance: SourceBalance | null | BankSourceReason;
  /** The movements of a file of the same period. Null without a file to compare. */
  statement: ImportedRow[] | null;
}

/** The only words of a label that can be printed. */
const FIRST_WORDS = [
  "CARTE",
  "PRELEVEMENT",
  "VIR",
  "VIREMENT",
  "FRAIS",
  "REMISE",
  "RETRAIT",
  "CHEQUE",
  "COTISATION",
];
const CURRENCY_CODE = /^[A-Z]{3}$/;
const MAX_DAYS_APART = 3;

const labelOf = ({ labels }: BankTransaction) => labels.join(" ").trim();
const firstWordOf = (label: string) => label.split(/\s/, 1)[0] ?? "";
const yesOrNo = (value: boolean) => (value ? "yes" : "no");

/** What the source says of the bank itself: nothing here belongs to a user. */
export function describeBankDetails(details: BankDetails): string[] {
  return [
    `Consent length: ${Math.floor(details.maximumConsentSeconds / SECONDS_PER_DAY)} days`,
    `Beta: ${yesOrNo(details.isBeta)}`,
    `Required headers: ${details.requiredHeaders.join(", ") || "none"}`,
  ];
}

/** The lines of the report. `today` is YYYY-MM-DD. */
export function describeBankAnswer(accounts: readonly ProbedAccount[], today: string): string[] {
  return accounts.flatMap((account, index) => [
    `Account ${index + 1}`,
    ...describeAccount(account, today).map((line) => `  ${line}`),
  ]);
}

function describeAccount(account: ProbedAccount, today: string): string[] {
  const { hasFingerprint, currency, label, transactions, balance } = account;
  return [
    `Account number fingerprint: ${yesOrNo(hasFingerprint)}`,
    `Currency: ${describeCurrency(currency)}`,
    `Label length: ${label?.length ?? "none"}`,
    ...(typeof transactions === "string"
      ? [`Transactions: failed (${transactions})`]
      : describeTransactions(transactions, account.statement, today)),
    `Balance: ${describeBalance(balance)}`,
  ];
}

function describeCurrency(currency: string | null): string {
  if (currency === null) return "none";
  return CURRENCY_CODE.test(currency) ? currency : "unexpected format";
}

function describeBalance(balance: ProbedAccount["balance"]): string {
  if (balance === null) return "none";
  if (typeof balance === "string") return `failed (${balance})`;
  const date = balance.date === null ? "without" : "with";
  const sign = balance.amountText.startsWith("-") ? "with" : "without";
  return `found, ${date} a date, ${sign} a minus sign`;
}

function describeTransactions(
  transactions: readonly BankTransaction[],
  statement: readonly ImportedRow[] | null,
  today: string,
): string[] {
  const booked = transactions.filter(({ isBooked }) => isBooked);
  const share = (test: (transaction: BankTransaction) => boolean) =>
    `${booked.filter(test).length} of ${booked.length}`;

  const oldest = oldestDate(transactions);
  const references = new Map<string, number>();
  for (const { reference } of booked) {
    if (reference) references.set(reference, (references.get(reference) ?? 0) + 1);
  }
  const textCounts = booked.map(({ labels }) => labels.length);
  const labels = booked.map(labelOf).filter((label) => label !== "");
  const knownLabels = labels.filter((label) => readBankLabel(label) !== null);

  return [
    `Transactions: ${booked.length} booked, ${transactions.length - booked.length} not booked`,
    `Days between the oldest and today: ${oldest === null ? "none" : daysBetween(oldest, today)}`,
    `Booked with a booking date: ${share(({ bookingDate }) => bookingDate !== null)}`,
    `Booked with a reference: ${share(({ reference }) => Boolean(reference))}`,
    `Booked with the reference "0": ${share(({ reference }) => reference === "0")}`,
    `Booked with a reference used twice, "0" aside: ${share(
      ({ reference }) => reference !== "0" && (references.get(reference ?? "") ?? 0) > 1,
    )}`,
    `Booked with a label: ${labels.length} of ${booked.length}`,
    `Booked with a counterparty: ${share(({ counterparty }) => Boolean(counterparty))}`,
    `Texts per label: ${booked.length === 0 ? "none" : `${lowest(textCounts)} to ${highest(textCounts)}`}`,
    `Longest label text: ${highest(booked.flatMap((row) => row.labels.map((text) => text.length)))}`,
    `First words of labels: ${describeFirstWords(labels)}`,
    `Labels Demain recognises: ${knownLabels.length} of ${labels.length}`,
    `Amounts Demain cannot read: ${share((transaction) => signedAmount(transaction) === null)}`,
    ...(statement === null ? [] : compareWithStatement(booked, statement)),
  ];
}

// Not a spread in `Math.max`, which a very long list would overflow.
const highest = (values: readonly number[]) => values.reduce((a, b) => Math.max(a, b), 0);
const lowest = (values: readonly number[]) => values.reduce((a, b) => Math.min(a, b), Infinity);

function oldestDate(transactions: readonly BankTransaction[]): string | null {
  return transactions.reduce<string | null>(
    (oldest, { bookingDate }) =>
      bookingDate !== null && (oldest === null || bookingDate < oldest) ? bookingDate : oldest,
    null,
  );
}

function describeFirstWords(labels: readonly string[]): string {
  const countOf = (word: string) => labels.filter((label) => firstWordOf(label) === word).length;
  const known = FIRST_WORDS.map((word) => ({ word, count: countOf(word) }));
  const other = labels.length - known.reduce((total, { count }) => total + count, 0);
  const found = [...known, { word: "other", count: other }].filter(({ count }) => count > 0);
  return found.map(({ word, count }) => `${word} ${count}`).join(", ") || "none";
}

/** In minor units, negative when it leaves the account. Null when the text is not an amount. */
function signedAmount({ amountText, currency, direction }: BankTransaction): number | null {
  try {
    return applyBalanceSide(parseAmount(amountText, currency, "."), direction);
  } catch {
    // The error holds the amount: only the fact that it failed is kept.
    return null;
  }
}

function compareWithStatement(
  booked: readonly BankTransaction[],
  statement: readonly ImportedRow[],
): string[] {
  const start = oldestDate(booked);
  const rows = statement.filter(({ date }) => start !== null && date >= start);
  const { pairsByDays, severalCount } = pairMovements(booked, rows);
  const pairs = pairsByDays.flat();
  const ofRows = (count: number) => `${count} of ${rows.length}`;
  const ofPairs = (test: (pair: Pair) => boolean) =>
    `${pairs.filter(test).length} of ${pairs.length}`;

  return [
    `Statement: ${statement.length} movements, ${rows.length} since the oldest movement of the bank`,
    ...pairsByDays.map(
      (found, days) =>
        `One bank movement with the same amount, ${describeDistance(days)}: ${ofRows(found.length)}`,
    ),
    `Several bank movements possible: ${ofRows(severalCount)}`,
    `No bank movement found: ${ofRows(rows.length - pairs.length - severalCount)}`,
    `Same label: ${ofPairs(({ row, movement }) => normalizeLabel(row.label) === normalizeLabel(labelOf(movement)))}`,
    `FITID equal to the reference: ${ofPairs(
      ({ row, movement }) => row.externalId !== null && row.externalId === movement.reference,
    )}`,
  ];
}

function describeDistance(days: number): string {
  if (days === 0) return "same day";
  return days === 1 ? "1 day apart" : `${days} days apart`;
}

interface Pair {
  row: ImportedRow;
  movement: BankTransaction;
}

/**
 * Pairs each row with the one bank movement of the same amount, the closest days first: a movement
 * is then not taken by a row of another day. A row with several possible ones gets none.
 */
function pairMovements(
  booked: readonly BankTransaction[],
  rows: readonly ImportedRow[],
): { pairsByDays: Pair[][]; severalCount: number } {
  const byAmount = Map.groupBy(booked, signedAmount);
  const taken = new Set<BankTransaction>();
  const pairsByDays: Pair[][] = [];
  let severalCount = 0;
  let left = rows;
  for (let days = 0; days <= MAX_DAYS_APART; days += 1) {
    const pairs: Pair[] = [];
    left = left.filter((row) => {
      const [movement, ...others] = (byAmount.get(row.amount) ?? []).filter(
        (candidate) =>
          !taken.has(candidate) &&
          candidate.bookingDate !== null &&
          Math.abs(daysBetween(row.date, candidate.bookingDate)) === days,
      );
      if (movement === undefined) return true;
      if (others.length > 0) {
        severalCount += 1;
      } else {
        taken.add(movement);
        pairs.push({ row, movement });
      }
      return false;
    });
    pairsByDays.push(pairs);
  }
  return { pairsByDays, severalCount };
}
