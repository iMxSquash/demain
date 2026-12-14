"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { hasPageFade } from "./page-fade";

// A template mounts again on every navigation, so the page content enters each time. The
// entrance is the CSS utility, which runs from the first paint and is instant under reduced
// motion (DESIGN section 6, Motion). A class, never a style attribute (content security policy).
// The shell stays in the layout and never moves.
export default function Template({ children }: { children: ReactNode }) {
  return <div className={hasPageFade(usePathname()) ? "motion-enter" : undefined}>{children}</div>;
}
