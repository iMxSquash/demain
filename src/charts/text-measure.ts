"use client";

import { useEffect, useState } from "react";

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
