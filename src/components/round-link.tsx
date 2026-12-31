import { ArrowUpRight } from "@phosphor-icons/react/ssr";

import { SectionLink } from "../app/navigation/section-link";
import { Icon } from "./icon";
import { ROUND_LINK_CLASS } from "./round-button";

/** The round link of a card title to the page it leads to (DESIGN.md section 25, "Card links"). */
export function RoundLink({
  href,
  label,
}: {
  href: string;
  /** Its only name: required. */ label: string;
}) {
  return (
    <SectionLink href={href} aria-label={label} className={ROUND_LINK_CLASS}>
      <Icon icon={ArrowUpRight} size={18} />
    </SectionLink>
  );
}
