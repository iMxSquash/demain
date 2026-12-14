import { ArrowUpRight } from "@phosphor-icons/react/ssr";
import Link from "next/link";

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
    <Link href={href} aria-label={label} className={ROUND_LINK_CLASS}>
      <Icon icon={ArrowUpRight} size={18} />
    </Link>
  );
}
