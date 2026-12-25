import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./icon";

/** A 64 px row that opens another page, one per `li` of a divided list (DESIGN.md section 25). */
export function LinkRow({
  href,
  icon,
  children,
}: {
  href: string;
  icon: PhosphorIcon;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="-mx-3 flex min-h-16 items-center gap-3 rounded-option px-3 hover-fine:bg-control-hover"
    >
      <Icon icon={icon} />
      {children}
    </Link>
  );
}
