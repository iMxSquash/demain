"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";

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

  // Counted, not a flag: a page that was left is shown again, and an old reading must stay dropped.
  const readings = useRef(0);
  const dropReading = useCallback(() => {
    readings.current += 1;
  }, []);
  // Next.js hides a page it leaves: files still being read must not bring the user back.
  useEffect(() => dropReading, [dropReading]);

  /** Null when the user left, cancelled or started another reading meanwhile. */
  async function unlessDropped<T>(reading: Promise<T>): Promise<T | null> {
    const id = ++readings.current;
    const files = await reading;
    return id === readings.current ? files : null;
  }

  /** Resolves to false when a lone CSV file needs the mapping form, which only the import page has. */
  async function openReview({ accountId, sources, mapping, queue }: ReviewRequest) {
    // A mapping set by hand belongs to the lone file of the mapping form.
    const mappings: MappingsBySource = mapping == null ? {} : { 0: mapping };
    const files = await unlessDropped(
      stageFiles(sources, String(accountId), { columns: {}, mappings }),
    );
    if (files === null) return true;
    if (queue === null && files.length === 1 && files[0]?.needsMapping === true) return false;

    const snapshot = latestLedger.current;
    setQueue(queue);
    if (queue === null) setSorting(null);
    setReview((current) => ({
      session: (current?.session ?? 0) + 1,
      accountId,
      settledAccountId: queue === null ? null : accountId,
      sources,
      files,
      ...snapshot,
      storedOverflowAccounts: snapshot.overflowAccounts,
      overflowChoices: [],
      columnChoices: {},
      mappings,
      batch: 1,
    }));
    router.push("/imports/review");
    return true;
  }

  /** Drops what was not imported: the review, the accounts after it and the sorting. */
  function leaveReview() {
    dropReading();
    setReview(null);
    setQueue(null);
    setSorting(null);
    router.push("/imports");
  }

  return {
    ...staging,
    identifyFiles: (files: File[]) => unlessDropped(staging.identifyFiles(files)),
    openReview,
    dropReading,
    leaveReview,
  };
}
