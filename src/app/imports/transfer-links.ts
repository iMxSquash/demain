import { transferReferenceOf } from "../../domain/bank-label";
import { isFileToImport } from "../../domain/import-review";
import {
  findTransferMatches,
  type TransferMatch,
  type TransferSide,
} from "../../domain/transfer-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import { rowToImport, type ReviewFile, type ReviewRow, type RowPlace } from "./review-state";

/** What the user chose, by file then by `transferChoiceKey`: a candidate, or null to leave the row as it is. */
export type TransferChoices = ReadonlyMap<number, ReadonlyMap<string, number | null>>;

export interface ReviewTransfer extends RowPlace {
  match: TransferMatch<TransferCandidate>;
  /** The candidate to link; null when the row is left as it is. */
  chosenId: number | null;
}

/**
 * Names a choice by the line of its row, the candidates offered and what proves them, as `choiceKey`
 * does: a link made on a reference does not stand once the row lost it.
 */
export function transferChoiceKey(
  line: number,
  { certainty, candidates }: Pick<TransferMatch<TransferCandidate>, "certainty" | "candidates">,
): string {
  return `${line}:${certainty}:${candidates.map(({ id }) => id).join(",")}`;
}

/**
 * The rows of the review that may be the other side of a recorded movement. The files are matched
 * together, so a movement is proposed once over the whole review, and linked once at most. An
 * imported file keeps the links it recorded. A row that only waits for its savings account is
 * matched too: linking it settles that.
 */
export function reviewTransfers(
  files: readonly ReviewFile[],
  receiving: { accountId: number; currency: string },
  candidates: readonly TransferCandidate[],
  choices: TransferChoices,
): ReviewTransfer[] {
  const recorded = files.flatMap(({ outcome }) => outcome?.transfers ?? []);
  const taken = takenCandidates(recorded);
  // This runs at each key typed in a row, and the matching compares every pair: the amounts found
  // on one side only are left out first.
  const candidateAmounts = new Set(candidates.map(({ amount }) => -amount));
  const rows = files.flatMap((file, fileIndex) =>
    !isFileToImport(file)
      ? []
      : file.rows.flatMap((row, rowIndex) => {
          const movement = rowToImport(row, receiving.currency);
          if (movement === null || !candidateAmounts.has(movement.amount)) return [];
          const { date, amount } = movement;
          const { description, paymentMode } = row.details;
          const reference = transferReferenceOf({ label: row.draft.label, description });
          return [
            {
              place: { file: fileIndex, row: rowIndex },
              line: row.line,
              side: { ...receiving, date, amount, reference, paymentMode },
            },
          ];
        }),
  );
  const rowAmounts = new Set(rows.map(({ side }) => -side.amount));
  const matches = findTransferMatches(
    rows.map(({ side }, id): TransferSide => ({ id, ...side })),
    candidates.filter(({ id, amount }) => rowAmounts.has(amount) && !taken.has(id)),
  );
  return [
    ...recorded,
    ...matches.flatMap((match) => {
      const row = rows[match.rowId];
      if (row === undefined) return [];
      const choice = choices.get(row.place.file)?.get(transferChoiceKey(row.line, match));
      const wanted = choice === undefined ? (match.proposed?.id ?? null) : choice;
      const chosenId = wanted === null || taken.has(wanted) ? null : wanted;
      if (chosenId !== null) taken.add(chosenId);
      return [{ ...row.place, match, chosenId }];
    }),
  ];
}

/** The movements a row already takes: no other row can be linked with them. */
export function takenCandidates(transfers: readonly ReviewTransfer[]): Set<number> {
  return new Set(transfers.flatMap(({ chosenId }) => chosenId ?? []));
}

/** The recorded movement a row is linked with; undefined when it is left as it is. */
function chosenCandidate({ match, chosenId }: ReviewTransfer): TransferCandidate | undefined {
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
interface TransferGroups {
  /** Proven by the bank reference, one row for one movement: linked unless the user unlinks it. */
  proven: ReviewTransfer[];
  /** The reference fits several movements, or several rows: the user picks. */
  toChoose: ReviewTransfer[];
  /** Same day and same amount only. */
  toConfirm: ReviewTransfer[];
}

export function groupTransfers(
  files: readonly ReviewFile[],
  transfers: readonly ReviewTransfer[],
): TransferGroups {
  const open = transfers.filter(({ file }) => {
    const source = files[file];
    return source !== undefined && isFileToImport(source);
  });
  const isCertain = ({ match }: ReviewTransfer) => match.certainty === "certain";
  return {
    proven: open.filter(({ match }) => match.proposed !== null),
    toChoose: open.filter((entry) => isCertain(entry) && entry.match.proposed === null),
    toConfirm: open.filter((entry) => !isCertain(entry)),
  };
}

/** A candidate for a row, or null to leave the row as it is. */
export interface TransferChoice {
  transfer: ReviewTransfer;
  candidateId: number | null;
}

/** The checkbox for all the proven transfers: where it stands, and the choices of a press. */
export function linkAll(proven: readonly ReviewTransfer[]): {
  checked: boolean | "mixed";
  toggled: TransferChoice[];
} {
  const linkedCount = proven.filter(({ chosenId }) => chosenId !== null).length;
  const isAllLinked = linkedCount === proven.length;
  return {
    checked: linkedCount === 0 ? false : isAllLinked ? true : "mixed",
    toggled: proven.map((transfer) => ({
      transfer,
      candidateId: isAllLinked ? null : (transfer.match.proposed?.id ?? null),
    })),
  };
}

/**
 * The choices with new ones, each kept by the line of its row. A movement goes to the last row that
 * takes it: an earlier choice, in a file left out since, does not take it back.
 */
export function withTransferChoices(
  choices: TransferChoices,
  files: readonly ReviewFile[],
  added: readonly TransferChoice[],
): TransferChoices {
  const moved = new Set(added.flatMap(({ candidateId }) => candidateId ?? []));
  const next = new Map(
    [...choices].map(([file, byKey]) => [
      file,
      new Map([...byKey].filter(([, id]) => id === null || !moved.has(id))),
    ]),
  );
  for (const { transfer, candidateId } of added) {
    const line = files[transfer.file]?.rows[transfer.row]?.line;
    if (line === undefined) continue;
    const byKey = next.get(transfer.file) ?? new Map<string, number | null>();
    next.set(transfer.file, byKey.set(transferChoiceKey(line, transfer.match), candidateId));
  }
  return next;
}
