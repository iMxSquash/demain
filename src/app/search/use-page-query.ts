"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useEffectEvent, useOptimistic, useState } from "react";

const TYPING_DELAY_MS = 250;

export interface PageQuery<T> {
  /** What the controls show: the last choices, even when the page has not followed yet. */
  shown: T;
  /** The address of a link to other values. */
  hrefOf: (change: Partial<T>) => string;
  /** `push` adds a step to the history: for a link, not for a filter. */
  apply: (change: Partial<T>, options?: { push?: boolean }) => void;
  /** The text of the search, applied when the user pauses. */
  type: (text: string) => void;
}

/**
 * The values a page reads in its address, changed from the page itself. The controls that change
 * them share one instance: a choice made while another one is on its way keeps both.
 */
export function usePageQuery<T extends { q: string }>(
  values: T,
  pageHref: (values: T) => string,
): PageQuery<T> {
  const router = useRouter();
  const [applied, setApplied] = useOptimistic(values);
  // The text being typed, until the page shows what it finds.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft === null ? applied : { ...applied, q: draft };

  function apply(change: Partial<T>, { push = false }: { push?: boolean } = {}) {
    const next = { ...shown, ...change };
    // Replaces a text still being typed, which would come back otherwise.
    if (change.q !== undefined) setDraft(change.q);
    startTransition(() => {
      setApplied(next);
      // Not a letter typed since then.
      setDraft((current) => (current === next.q ? null : current));
      router[push ? "push" : "replace"](pageHref(next), { scroll: false });
    });
  }

  const applyDraft = useEffectEvent(() => {
    if (draft !== null) apply({ q: draft } as Partial<T>);
  });
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(applyDraft, TYPING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft]);

  // A text not applied yet belongs to its address: Back forgets it, and so does leaving the page,
  // which Next.js hides instead of unmounting it.
  useEffect(() => {
    const forget = () => setDraft(null);
    window.addEventListener("popstate", forget);
    return () => {
      window.removeEventListener("popstate", forget);
      forget();
    };
  }, []);

  return {
    shown,
    hrefOf: (change) => pageHref({ ...applied, ...change }),
    apply,
    type: (text) => setDraft(text === applied.q ? null : text),
  };
}
