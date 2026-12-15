"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

/** Width of a chart before its element is measured. */
export const FALLBACK_WIDTH = 640;

type Dimension = "clientWidth" | "clientHeight";

function useElementDimension(
  ref: RefObject<HTMLElement | null>,
  dimension: Dimension,
  fallback: number,
): number {
  const [size, setSize] = useState(fallback);

  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    // One source of truth for the first read and every resize.
    const read = () => setSize(element[dimension]);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, dimension]);

  return size;
}

/**
 * Width in pixels of an element, followed as it resizes. Charts draw at this
 * width instead of scaling a fixed viewBox, so their text keeps its size and a
 * phone never gets a horizontal scroll. `fallback` is used for the server
 * render and the first client render, so both produce the same markup.
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  return useElementDimension(ref, "clientWidth", fallback);
}

/** The same for the height, when the stylesheet sets it from a container query. */
export function useElementHeight(ref: RefObject<HTMLElement | null>, fallback: number): number {
  return useElementDimension(ref, "clientHeight", fallback);
}
