"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Text is measured once the web font is in, or widths are those of the fallback. */
export function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}

export function textWidth(node: SVGTextElement | null): number {
  return node === null ? 0 : Math.ceil(node.getComputedTextLength());
}

/** `text` as it fits in `room` pixels, cut with an ellipsis, measured with a hidden text node. */
export function ellipsize(measure: SVGTextElement, text: string, room: number): string {
  measure.textContent = text;
  if (measure.getComputedTextLength() <= room) return text;
  let cut = text;
  while (cut.length > 1 && measure.getComputedTextLength() > room) {
    cut = cut.slice(0, -1);
    measure.textContent = `${cut.trimEnd()}…`;
  }
  return measure.textContent;
}

/**
 * Names as they fit in `room` pixels, the full name staying in the title of a cut one. `measureRef`
 * goes on a hidden text node. In a hidden diagram no word has a width: measured once `isDrawn`.
 */
export function useFittedNames(labels: string[], room: number, isDrawn: boolean) {
  const measureRef = useRef<SVGTextElement>(null);
  const fontsReady = useFontsReady();
  const [names, setNames] = useState(labels);
  const key = labels.join("\n");
  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (measure === null || !isDrawn) return;
    setNames(key.split("\n").map((name) => ellipsize(measure, name, room)));
  }, [key, room, fontsReady, isDrawn]);
  return { names, measureRef };
}
