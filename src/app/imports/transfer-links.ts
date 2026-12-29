import { readTransferReference } from "../../domain/bank-label";
import { readImportDraft } from "../../domain/import-draft";
import { isFileRecorded } from "../../domain/import-review";
import {
  findTransferMatches,
  type TransferMatch,
  type TransferSide,
} from "../../domain/transfer-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import type { ReviewFile, ReviewRow, RowPlace } from "./review-state";

/** What the user chose, by file then by `transferChoiceKey`: a candidate, or null to leave the row as it is. */
export type TransferChoices = ReadonlyMap<number, ReadonlyMap<string, number | null>>;

export interface ReviewTransfer extends RowPlace {
  match: TransferMatch<TransferCandidate>;
  /** The candidate to link; null when the row is left as it is. */
  chosenId: number | null;
}

/** Names a choice by the line of its row and the candidates offered, as `choiceKey` does. */
export function transferChoiceKey(
  line: number,
  { candidates }: Pick<TransferMatch<TransferCandidate>, "candidates">,
): string {
  return `${line}:${candidates.map(({ id }) => id).join(",")}`;
}

/**
 * The rows of the review that may be the other side of a recorded movement. The files are matched
 * together, so a movement is proposed once over the whole review, and linked once at most. A row
 * that only waits for its savings account is matched too: linking it settles that.
 */
export function reviewTransfers(
  files: readonly ReviewFile[],
  receiving: { accountId: number; currency: string },
  candidates: readonly TransferCandidate[],
  choices: TransferChoices,
): ReviewTransfer[] {
  const rows = files.flatMap((file, fileIndex) =>
    !isFileRecorded(file)
      ? []
      : file.rows.flatMap((row, rowIndex) => {
          const reading = readImportDraft(row.draft, receiving.currency);
          if (row.isDuplicate || !reading.ok) return [];
          const { date, amount } = reading.row;
          const { description, paymentMode } = row.details;
          const reference =
            readTransferReference(description ?? "") ?? readTransferReference(row.draft.label);
          return [
            {
              place: { file: fileIndex, row: rowIndex },
              line: row.line,
              side: { ...receiving, date, amount, reference, paymentMode },
            },
          ];
        }),
  );
  // The matching compares every pair: an amount no row carries is left out first.
  const amounts = new Set(rows.map(({ side }) => -side.amount));
  const sides = rows.map(({ side }, id): TransferSide => ({ id, ...side }));
  const taken = new Set<number>();
  return findTransferMatches(
    sides,
    candidates.filter(({ amount }) => amounts.has(amount)),
  ).flatMap((match) => {
    const row = rows[match.rowId];
    if (row === undefined) return [];
    const choice = choices.get(row.place.file)?.get(transferChoiceKey(row.line, match));
    const wanted = choice === undefined ? (match.proposed?.id ?? null) : choice;
    const chosenId = wanted === null || taken.has(wanted) ? null : wanted;
    if (chosenId !== null) taken.add(chosenId);
    return [{ ...row.place, match, chosenId }];
  });
}

/** The recorded movement a row is linked with; undefined when it is left as it is. */
export function chosenCandidate({
  match,
  chosenId,
}: ReviewTransfer): TransferCandidate | undefined {
  return match.candidates.find(({ id }) => id === chosenId);
}

function linkedRow(row: ReviewRow, other: TransferCandidate, linkedTo: string): ReviewRow {
  return {
    ...row,
    details: {
      ...row.details,
      // The two sides have opposite signs.
      type: other.amount > 0 ? "expense" : "income",
      categoryId: null,
      savingsAccountId: null,
      paymentMode: "transfer",
    },
    problem: null,
    needsConfirmation: false,
    confirmReasons: [],
    linkedTo,
  };
}

/** The files as they will be recorded: a linked row is a plain movement with no category. */
export function withLinkedRows(
  files: readonly ReviewFile[],
  transfers: readonly ReviewTransfer[],
  accountNames: ReadonlyMap<number, string>,
): ReviewFile[] {
  const linked = Map.groupBy(
    transfers.filter(({ chosenId }) => chosenId !== null),
    ({ file }) => file,
  );
  return files.map((file, fileIndex) => {
    const others = new Map(
      linked.get(fileIndex)?.map((transfer) => [transfer.row, chosenCandidate(transfer)]),
    );
    if (others.size === 0) return file;
    return {
      ...file,
      rows: file.rows.map((row, index) => {
        const other = others.get(index);
        return other === undefined
          ? row
          : linkedRow(row, other, accountNames.get(other.accountId) ?? other.accountName);
      }),
    };
  });
}

/** What the panel asks, for the files still to import. */
export interface TransferGroups {
  /** One movement, proven by the bank reference. */
  proven: ReviewTransfer[];
  /** Several movements carry the reference: the user picks one. */
  provenSeveral: ReviewTransfer[];
  /** Same day and same amount only. */
  toConfirm: ReviewTransfer[];
}

export function groupTransfers(
  files: readonly ReviewFile[],
  transfers: readonly ReviewTransfer[],
): TransferGroups {
  const open = transfers.filter(({ file }) => {
    const phase = files[file]?.phase;
    return phase === "reviewing" || phase === "importing";
  });
  const isProven = ({ match }: ReviewTransfer) => match.certainty === "certain";
  const isAlone = ({ match }: ReviewTransfer) => match.candidates.length === 1;
  return {
    proven: open.filter((transfer) => isProven(transfer) && isAlone(transfer)),
    provenSeveral: open.filter((transfer) => isProven(transfer) && !isAlone(transfer)),
    toConfirm: open.filter((transfer) => !isProven(transfer)),
  };
}

/** A candidate for a row, or null to leave the row as it is. */
export interface TransferChoice {
  transfer: ReviewTransfer;
  candidateId: number | null;
}

/** The movements a row already takes: no other row can be linked with them. */
export function takenCandidates(transfers: readonly ReviewTransfer[]): Set<number> {
  return new Set(transfers.flatMap(({ chosenId }) => chosenId ?? []));
}

/**
 * The checkbox for all the proven transfers: how many it links, where it stands, and the choices of
 * a press. Two rows may share one movement: it counts once, and the first of them takes it.
 */
export function linkAll(
  proven: readonly ReviewTransfer[],
  taken: ReadonlySet<number>,
): { count: number; checked: boolean | "mixed"; toggled: TransferChoice[] } {
  const seen = new Set(taken);
  const toLink = proven.flatMap((transfer): TransferChoice[] => {
    const candidateId = transfer.match.candidates[0]?.id;
    if (candidateId === undefined || seen.has(candidateId)) return [];
    seen.add(candidateId);
    return [{ transfer, candidateId }];
  });
  const linked = proven.filter(({ chosenId }) => chosenId !== null);
  return {
    count: linked.length + toLink.length,
    checked: linked.length === 0 ? false : toLink.length === 0 ? true : "mixed",
    toggled:
      toLink.length > 0 ? toLink : linked.map((transfer) => ({ transfer, candidateId: null })),
  };
}

/** The choices with new ones, each kept by the line of its row. */
export function withTransferChoices(
  choices: TransferChoices,
  files: readonly ReviewFile[],
  added: readonly TransferChoice[],
): TransferChoices {
  const next = new Map(choices);
  for (const { transfer, candidateId } of added) {
    const line = files[transfer.file]?.rows[transfer.row]?.line;
    if (line === undefined) continue;
    const key = transferChoiceKey(line, transfer.match);
    next.set(transfer.file, new Map(next.get(transfer.file)).set(key, candidateId));
  }
  return next;
}
