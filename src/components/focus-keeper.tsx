"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { removalTarget } from "./focus-after-removal";

/**
 * Keeps the focus in a list whose row just left with the control that had it, which would drop it on
 * the body (WCAG 2.4.3). It waits for the new list to be drawn, and never takes the focus from
 * another control.
 */
export function FocusKeeper({
  ids,
  headingId,
  toNextRow = false,
  children,
}: {
  /** The DOM id of the main control of each row, in order. */
  ids: readonly string[];
  /** Must be focusable (`takesFocus` of `PageSection`). */
  headingId: string;
  /** Moves to the control of the next row, and to the heading only when there is none. */
  toNextRow?: boolean;
  children: ReactNode;
}) {
  const previous = useRef<readonly string[] | null>(null);

  useEffect(() => {
    const target = previous.current === null ? null : removalTarget(previous.current, ids);
    previous.current = ids;
    if (target === null) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const next = toNextRow ? target.next : null;
    // The heading can be hundreds of rows above: the place where the row was stays in view.
    document.getElementById(next ?? headingId)?.focus({ preventScroll: next === null });
  }, [ids, headingId, toNextRow]);

  // Next.js hides a page instead of unmounting it: what changed meanwhile must not move the focus.
  useEffect(
    () => () => {
      previous.current = null;
    },
    [],
  );

  return children;
}
