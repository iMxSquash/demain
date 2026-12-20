"use client";

import { useEffect } from "react";

const OPEN_TIPS = "[data-tip]:is(:hover, :focus-visible, :has(:focus-visible))";

/** Escape closes the CSS tooltips (`data-tip`) until the pointer or the focus comes back (WCAG 1.4.13). */
export function TooltipEscape() {
  useEffect(() => {
    function close(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      for (const tip of document.querySelectorAll(OPEN_TIPS))
        tip.setAttribute("data-tip-closed", "");
    }
    function reset(event: PointerEvent | FocusEvent) {
      const tip =
        event.target instanceof Element ? event.target.closest("[data-tip-closed]") : null;
      if (
        tip !== null &&
        !(event.relatedTarget instanceof Node && tip.contains(event.relatedTarget))
      )
        tip.removeAttribute("data-tip-closed");
    }
    document.addEventListener("keydown", close);
    document.addEventListener("pointerout", reset);
    document.addEventListener("focusout", reset);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerout", reset);
      document.removeEventListener("focusout", reset);
    };
  }, []);

  return null;
}
