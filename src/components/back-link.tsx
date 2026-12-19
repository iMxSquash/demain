import { ArrowLeft } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./icon";

/** The link to the parent page, above the title (DESIGN.md section 25, "Title row"). */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 self-start rounded-pill pr-2 text-body text-text-muted hover-fine:text-text"
    >
      <Icon icon={ArrowLeft} />
      {children}
    </Link>
  );
}
