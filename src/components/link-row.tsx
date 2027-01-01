import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./icon";

/** A 64 px row that opens another page, one per `li` of a divided list (DESIGN.md section 25). */
export function LinkRow({
  href,
  icon,
  initials,
  children,
}: {
  href: string;
  children: ReactNode;
} & (
  | { icon: PhosphorIcon; initials?: never }
  /** Drawn in a circle, for a row with no icon of its own, such as a bank. */
  | { icon?: never; initials: string }
)) {
  return (
    <Link
      href={href}
      className="-mx-3 flex min-h-16 items-center gap-3 rounded-option px-3 hover-fine:bg-control-hover"
    >
      {icon === undefined ? (
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full border border-border-glass bg-control text-caption font-medium"
        >
          {initials}
        </span>
      ) : (
        <Icon icon={icon} />
      )}
      {children}
    </Link>
  );
}
