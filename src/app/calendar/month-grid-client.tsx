"use client";

import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";

import { dayShownIn } from "./day-shown";
import { DAY_HEADING_SELECTOR } from "./focus-targets";
import { reduceGridKey } from "./month-grid-keyboard";
import { rememberDay, useRememberedDay } from "./remembered-day";

interface MonthGridClientProps {
  /** YYYY-MM. */
  month: string;
  weekStart: number;
  /** YYYY-MM-DD. */
  today: string;
  /** The details panel of each day, drawn on the server; one is shown at a time. */
  details: Readonly<Record<string, ReactNode>>;
  /** The long date of each day, announced when its details open. */
  dayNames: Readonly<Record<string, string>>;
  /** The grid, already drawn on the server: it works as links without this component. */
  children: ReactNode;
}

const DAY_LINK_SELECTOR = "a[data-date]";
const ACTIVATION_KEYS = new Set(["Enter", " "]);

function dayLinkOf(target: EventTarget): HTMLAnchorElement | null {
  return target instanceof Element ? target.closest<HTMLAnchorElement>(DAY_LINK_SELECTOR) : null;
}

// The grid is one tab stop: the link of one day has tabindex 0, the others -1. Without JavaScript
// every link keeps its natural tab stop, so this only runs in the browser.
function setTabStop(root: HTMLElement, link: HTMLElement): void {
  for (const other of root.querySelectorAll<HTMLElement>(DAY_LINK_SELECTOR)) {
    other.tabIndex = -1;
  }
  link.tabIndex = 0;
}

/**
 * The behaviour of the month grid: roving focus, and the details of the selected day beside or under
 * the grid. The cells are server markup, drawn with the day the month opens on: when the user had
 * chosen another one, the selected state is written on them here.
 */
export function MonthGridClient({
  month,
  weekStart,
  today,
  details,
  dayNames,
  children,
}: MonthGridClientProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = dayShownIn(month, today, useRememberedDay());

  // Before the paint, so that the day drawn by the server never shows for a moment. It also runs when
  // the server draws the grid again, which can bring new cells with the selected state of today.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    for (const link of root.querySelectorAll<HTMLAnchorElement>(DAY_LINK_SELECTOR)) {
      const cell = link.closest<HTMLElement>('[role="gridcell"]');
      if (cell === null) continue;
      if (link.dataset.date === selected) {
        cell.setAttribute("aria-selected", "true");
        cell.dataset.selected = "true";
        setTabStop(root, link);
      } else {
        cell.removeAttribute("aria-selected");
        delete cell.dataset.selected;
      }
    }
  }, [selected, children]);

  function openDay(date: string): void {
    // The heading of the new day has to be there before it takes the focus.
    flushSync(() => rememberDay(date, today));
    rootRef.current?.querySelector<HTMLElement>(DAY_HEADING_SELECTOR)?.focus();
  }

  function focusDay(date: string): void {
    // Focusing the link runs `onFocus`, which moves the tab stop.
    rootRef.current?.querySelector<HTMLElement>(`a[data-date="${date}"]`)?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const focused = dayLinkOf(event.target)?.dataset.date;
    if (focused === undefined) return;
    const result = reduceGridKey(
      { focused, opened: selected },
      event.key,
      { shift: event.shiftKey, alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey },
      weekStart,
      month,
    );
    if (!result.handled) return;
    event.preventDefault();
    if (result.focused !== focused) focusDay(result.focused);
    if (result.opened !== null && ACTIVATION_KEYS.has(event.key)) openDay(result.opened);
  }

  function handleClick(event: MouseEvent<HTMLDivElement>): void {
    const date = dayLinkOf(event.target)?.dataset.date;
    const isPlainClick =
      event.button === 0 && !(event.shiftKey || event.ctrlKey || event.metaKey || event.altKey);
    if (date === undefined || !isPlainClick) return;
    event.preventDefault();
    openDay(date);
  }

  return (
    <div
      ref={rootRef}
      className="@min-[1180px]:grid @min-[1180px]:grid-cols-[minmax(0,1fr)_360px] @min-[1180px]:items-start @min-[1180px]:gap-4"
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onFocus={(event) => {
        const link = dayLinkOf(event.target);
        if (link !== null && rootRef.current !== null) setTabStop(rootRef.current, link);
      }}
    >
      {children}
      {/* There from the start: a region that appears with its text is often not announced. */}
      <p role="status" className="sr-only">
        {dayNames[selected]}
      </p>
      {details[selected]}
    </div>
  );
}
