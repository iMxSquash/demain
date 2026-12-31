"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { Button } from "../../components/button";
import { FocusKeeper } from "../../components/focus-keeper";
import { FieldError } from "../form-field";
import { loadTransactionsAction } from "./actions";
import { cursorOf, TRANSACTION_BATCH, type TransactionPage } from "./transaction-list-view";
import type { TransactionQuery } from "./transaction-query";
import { TransactionRows } from "./transaction-rows";

/**
 * Asks for the next batch before the end of the list is in view. Not from the upper half of the
 * screen: the reader is then in the add form under the list, which a batch would push away.
 */
const LOAD_MARGIN = "-50% 0px 600px 0px";

interface TransactionListProps {
  /** The rows the address asks for (`?count=`). */
  initial: TransactionPage;
  /** The search `initial` answers. */
  query: TransactionQuery;
  today: string;
  /** Must be focusable: it takes the focus when the control that had it leaves the list. */
  headingId: string;
}

/**
 * The list of transactions, which loads its next rows as its end comes near (DESIGN.md section 27,
 * "Loading more transactions"). The address keeps the number of rows, so a reload, Back and the
 * refresh that follows a change all draw the rows already seen.
 */
export function TransactionList({ initial, query, today, headingId }: TransactionListProps) {
  const t = useTranslations("transactions.list");
  const [source, setSource] = useState(initial);
  const [page, setPage] = useState(initial);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [announcement, setAnnouncement] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef(0);

  // The server sent the list again, after a change: it holds every row the address counts.
  if (source !== initial) {
    setSource(initial);
    setPage(initial);
    setStatus("idle");
  }

  // A batch on its way is dropped when the server sends a new list, whose end is elsewhere, and when
  // the page is left: Next.js hides it instead of unmounting it, and the address is another one.
  useEffect(
    () => () => {
      loadRef.current += 1;
      setStatus("idle");
    },
    [initial],
  );

  // Next.js takes the first refresh after a new `?count=` for a new page and scrolls to its top, in
  // a layout effect that runs after this one: the microtask puts the place back before the paint.
  const drawnRef = useRef<TransactionPage | null>(null);
  useLayoutEffect(() => {
    if (drawnRef.current !== null && drawnRef.current !== initial) {
      const top = window.scrollY;
      queueMicrotask(() => window.scrollTo({ top, behavior: "instant" }));
    }
    drawnRef.current = initial;
  }, [initial]);
  // Not when the reader comes back to the page: that one does start at the top.
  useLayoutEffect(
    () => () => {
      drawnRef.current = null;
    },
    [],
  );

  const load = useCallback(async () => {
    const after = cursorOf(page.rows);
    if (after === null) return;
    const current = ++loadRef.current;
    setStatus("loading");
    setAnnouncement("");
    try {
      const next = await loadTransactionsAction(after, query);
      if (loadRef.current !== current) return;
      const rows = [...page.rows, ...next.rows];
      setPage({ ...next, rows });
      setStatus("idle");
      setAnnouncement(t("loaded", { count: next.rows.length }));
      const url = new URL(window.location.href);
      url.searchParams.set("count", String(rows.length));
      window.history.replaceState(null, "", url);
    } catch {
      if (loadRef.current === current) setStatus("error");
    }
  }, [page, query, t]);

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
    document.getElementById(headingId)?.focus({ preventScroll: true });
    void load();
  }

  const isLoading = status === "loading";

  return (
    <FocusKeeper ids={page.rows.map((row) => String(row.id))} headingId={headingId}>
      {/* The list stays without them: the focus of the last row deleted goes to the heading. */}
      {page.rows.length === 0 ? null : (
        <TransactionRows rows={page.rows} today={today} isLoading={isLoading} />
      )}
      {status === "error" ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <FieldError message={t("loadError")} />
          <Button type="button" variant="secondary" onClick={retry}>
            {t("retry")}
          </Button>
        </div>
      ) : page.hasMore ? (
        <div ref={sentinelRef} className="min-h-px" />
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
