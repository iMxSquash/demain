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
