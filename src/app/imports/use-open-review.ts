"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import type { CsvMapping } from "../../domain/import-csv";
import { useReviewSession, type ImportQueue, type LedgerSnapshot } from "./review-session";
import type { MappingsBySource } from "./stage-sources";
import { useStaging } from "./use-staging";

interface ReviewRequest {
  accountId: number;
  sources: File[];
  /** Set by hand in the mapping form, for its lone file. */
  mapping?: CsvMapping | null;
  /** The queue this review is the current step of; null for a review of its own. */
  queue: ImportQueue | null;
}

/**
 * Opens the review of the files of one account, from the import page, the sorting page or the
 * review of the account before. `ledger` comes from the props of the page, which follow each
 * import: the transfers of an account are linked with what the one before it recorded.
 */
export function useOpenReview(ledger: LedgerSnapshot) {
  const router = useRouter();
  const { setReview, setQueue, setSorting } = useReviewSession();
  const staging = useStaging();
  const { stageFiles } = staging;

  // Read once the files are: the refresh that follows an import can come after the click.
  const latestLedger = useRef(ledger);
  useEffect(() => {
    latestLedger.current = ledger;
  }, [ledger]);

  // Next.js hides a page it leaves: files still being read must not bring the user back.
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const dropReading = () => {
    isHere.current = false;
  };

  /** Resolves to false when a lone CSV file needs the mapping form, which only the import page has. */
  async function openReview({ accountId, sources, mapping, queue }: ReviewRequest) {
    // A mapping set by hand belongs to the lone file of the mapping form.
    const mappings: MappingsBySource = mapping == null ? {} : { 0: mapping };
    const files = await stageFiles(sources, String(accountId), { columns: {}, mappings });
    if (!isHere.current) return true;
    if (queue === null && files.length === 1 && files[0]?.needsMapping === true) return false;

    const {
      overflowAccounts,
      assertionSnapshot,
      enteredPayments,
      transferCandidates,
      emptyAccounts,
      accountsWithImports,
      knownAccounts,
    } = latestLedger.current;
    setQueue(queue);
    if (queue === null) setSorting(null);
    setReview((current) => ({
      session: (current?.session ?? 0) + 1,
      accountId,
      settledAccountId: queue === null ? null : accountId,
      sources,
      files,
      overflowAccounts,
      storedOverflowAccounts: overflowAccounts,
      assertionSnapshot,
      enteredPayments,
      transferCandidates,
      emptyAccounts,
      accountsWithImports,
      knownAccounts,
      overflowChoices: [],
      columnChoices: {},
      mappings,
      batch: 1,
    }));
    router.push("/imports/review");
    return true;
  }

  return { ...staging, openReview, dropReading };
}
