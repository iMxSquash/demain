"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The `h1` of a validated scenario takes the focus when the page opens, as after the validation
 * redirects here (DESIGN section 20, "Result"), so a screen reader starts on it.
 */
export function FocusedHeading({ children }: { children: ReactNode }) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <h1 ref={headingRef} tabIndex={-1} className="text-heading font-medium outline-none">
      {children}
    </h1>
  );
}
