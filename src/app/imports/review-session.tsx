"use client";

import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import type { KnownStatementAccount } from "../../domain/account-match";
import type { AssertionLinkSnapshot } from "../../domain/import-assertions";
import type { PendingOverflow } from "../../domain/import-overflow";
import type { EmptyAccount } from "../../ledger/accounts";
import type { EnteredPaymentEntry } from "../../ledger/planned-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import type { AccountRef, OverflowAccount } from "../../domain/overflow";
import type { IdentifiedFile } from "./file-groups";
import type { StagedFile } from "./import-form-data";
import type { ColumnChoicesBySource, MappingsBySource } from "./stage-sources";

/** What a page knows of the ledger, which a review keeps as it was when its files were read. */
export interface LedgerSnapshot {
  /**
   * The balances of every account, archived ones included, when the files were read: the page
   * refreshes after each import, the plan must not.
   */
  overflowAccounts: OverflowAccount<AccountRef>[];
  /** The balance assertions and the movements when the files were read: the page refreshes after each import, the comparison must not. */
  assertionSnapshot: AssertionLinkSnapshot;
  /** The entries marked as paid when the files were read: what a bank row of a file may replace. */
  enteredPayments: EnteredPaymentEntry[];
  /** The recorded movements when the files were read: a row may be the other side of one. */
  transferCandidates: TransferCandidate[];
  /** The accounts without a movement when the files were read: the first statement may open one. */
  emptyAccounts: EmptyAccount[];
  /** The accounts that had imported statements when the files were read: savings rows may count them twice. */
  accountsWithImports: number[];
  /** The account of each statement number recorded so far, when the files were read. */
  knownAccounts: KnownStatementAccount[];
}

export interface Review extends LedgerSnapshot {
  accountId: number;
  /** The account the user gave these files to on the sorting page: they are not told it is another one's. */
  settledAccountId: number | null;
  /** The files as chosen, kept to read them again when the account changes. */
  sources: File[];
  files: StagedFile[];
  /** The same balances without the choices made so far: what a file needs is read from them. */
  storedOverflowAccounts: OverflowAccount<AccountRef>[];
  /** The overflow accounts chosen so far: written with the first file imported, never before. */
  overflowChoices: PendingOverflow[];
  /** The columns chosen by hand, by position in `sources`: a file is read again with its own. */
  columnChoices: ColumnChoicesBySource;
  /** The mappings set by hand, by position in `sources`: a file mapped by hand is read again with its own. */
  mappings: MappingsBySource;
  /** Counts the choices of files on the import page: each one starts a review of its own. */
  session: number;
  /** Counts the readings of the files: what was edited belongs to one of them. */
  batch: number;
}

/** The accounts of files dropped together, reviewed one after the other. */
export interface ImportQueue {
  steps: { accountId: number; sources: File[] }[];
  /** The step under review. */
  position: number;
}

/** The account that comes after the one under review, as the buttons that go to it say it. */
export interface NextAccount {
  name: string;
  /** From 1. */
  position: number;
  total: number;
  onOpen: () => void;
}

/** Files of several accounts, waiting for the user to say where each group goes. */
export interface Sorting {
  sources: File[];
  /** What was read of each source, in the same order. */
  files: IdentifiedFile[];
}

interface ReviewSession {
  review: Review | null;
  setReview: Dispatch<SetStateAction<Review | null>>;
  /** Null for a review opened straight from the import page. */
  queue: ImportQueue | null;
  setQueue: (queue: ImportQueue | null) => void;
  sorting: Sorting | null;
  setSorting: (sorting: Sorting | null) => void;
  /** Counts the reviews imported to the end: the field of the import page starts empty after each. */
  finishedReviews: number;
  finishReview: () => void;
}

const ReviewSessionContext = createContext<ReviewSession | null>(null);

/**
 * Holds the review in the browser while the user moves between the import and
 * its review page (ADR-016). It sits in the layout of `/imports`, which stays
 * mounted across that navigation: the chosen files cannot be sent through a URL
 * or kept on the server, and nothing is recorded until a file is imported.
 */
export function ReviewSessionProvider({
  children,
  initialReview = null,
}: {
  children: ReactNode;
  initialReview?: Review | null;
}) {
  const [review, setReview] = useState<Review | null>(initialReview);
  const [queue, setQueue] = useState<ImportQueue | null>(null);
  const [sorting, setSorting] = useState<Sorting | null>(null);
  const [finishedReviews, setFinishedReviews] = useState(0);
  const finishReview = () => setFinishedReviews((count) => count + 1);

  return (
    <ReviewSessionContext
      value={{
        review,
        setReview,
        queue,
        setQueue,
        sorting,
        setSorting,
        finishedReviews,
        finishReview,
      }}
    >
      {children}
    </ReviewSessionContext>
  );
}

export function useReviewSession(): ReviewSession {
  const session = useContext(ReviewSessionContext);
  if (session === null) throw new Error("useReviewSession needs a ReviewSessionProvider");
  return session;
}
