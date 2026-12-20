"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "../../components/button";
import { buttonClass } from "../../components/button-class";
import { FocusKeeper } from "../../components/focus-keeper";
import type { TransactionCursor } from "../../ledger/transactions";
import { FieldError } from "../form-field";
import styles from "./transaction-list.module.css";
import { cursorOf, TRANSACTION_BATCH, type TransactionPage } from "./transaction-list-view";
import { TransactionDays, TransactionTable } from "./transaction-rows";

/** Asks for the next batch before the end of the list is in view. */
const LOAD_MARGIN = "0px 0px 600px 0px";

interface TransactionListProps {
  /** The rows the address asks for (`?count=`). */
  initial: TransactionPage;
  today: string;
  /** Must be focusable: it takes the focus when the control that had it leaves the list. */
  headingId: string;
  loadMore: (after: TransactionCursor) => Promise<TransactionPage>;
}

/**
 * The list of transactions, which loads its next rows as its end comes near (DESIGN.md section 27,
 * "Loading more transactions"). The address keeps the number of rows, so a reload, Back and the
 * refresh that follows a change all draw the rows already seen.
 */
export function TransactionList({ initial, today, headingId, loadMore }: TransactionListProps) {
  const t = useTranslations("transactions.list");
  const [source, setSource] = useState(initial);
  const [page, setPage] = useState(initial);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [announcement, setAnnouncement] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);
  // Next.js hides a page instead of unmounting it: a late batch must not write in another address.
  const isShownRef = useRef(false);

  // The server sent the list again, after a change: it holds every row the address counts.
  if (source !== initial) {
    setSource(initial);
    setPage(initial);
    setStatus("idle");
  }

  useEffect(() => {
    isShownRef.current = true;
    return () => {
      isShownRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const after = cursorOf(page.rows);
    if (after === null) return;
    setStatus("loading");
    setAnnouncement("");
    try {
      const next = await loadMore(after);
      const rows = [...page.rows, ...next.rows];
      // A list the server sent meanwhile wins: these rows follow the old one.
      setPage((current) => (current === page ? { rows, hasMore: next.hasMore } : current));
      setStatus("idle");
      setAnnouncement(t("loaded", { count: next.rows.length }));
      if (isShownRef.current) {
        const url = new URL(window.location.href);
        url.searchParams.set("count", String(rows.length));
        window.history.replaceState(null, "", url);
      }
    } catch {
      setStatus("error");
    }
  }, [loadMore, page, t]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (sentinel === null || status !== "idle") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: LOAD_MARGIN },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [load, status]);

  function retry() {
    // The button leaves while the batch loads.
    document.getElementById(headingId)?.focus();
    void load();
  }

  const isLoading = status === "loading";

  return (
    <FocusKeeper ids={page.rows.map((row) => String(row.id))} headingId={headingId}>
      <div aria-busy={isLoading} className={styles.list}>
        <TransactionTable rows={page.rows} today={today} isLoading={isLoading} />
        <TransactionDays rows={page.rows} today={today} isLoading={isLoading} />
      </div>
      {status === "error" ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <FieldError message={t("loadError")} />
          <Button type="button" variant="secondary" onClick={retry}>
            {t("retry")}
          </Button>
        </div>
      ) : page.hasMore ? (
        <div ref={sentinelRef} className="flex min-h-px justify-center">
          <noscript>
            <a
              href={`?count=${page.rows.length + TRANSACTION_BATCH}`}
              className={buttonClass("secondary")}
            >
              {t("showMore")}
            </a>
          </noscript>
        </div>
      ) : page.rows.length > TRANSACTION_BATCH ? (
        <p className="text-center text-caption text-text-muted">{t("allLoaded")}</p>
      ) : null}
      {/* Outside the busy part, and there from the start: a region that appears with its text is
          often not announced. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </FocusKeeper>
  );
}
