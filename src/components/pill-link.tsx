import type { ReactNode } from "react";

import { SectionLink } from "../app/navigation/section-link";

// 44 px, padding 0 18 px, glass with its 1 px border, 15 px `text-muted` (DESIGN.md section 25, "Card links").
export const PILL_LINK_CLASS =
  "glass inline-flex min-h-11 items-center gap-2 rounded-pill px-4.5 text-body text-text-muted motion-press hover-fine:bg-control-hover hover-fine:text-text";

/** The bordered pill link to a neighbouring page, such as "Voir le calendrier" on Home. */
export function PillLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <SectionLink href={href} className={PILL_LINK_CLASS}>
      {children}
    </SectionLink>
  );
}
