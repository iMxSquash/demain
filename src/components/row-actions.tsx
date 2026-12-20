import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "./icon";
import { roundButtonClass } from "./round-button";

/** The icon buttons of a row (DESIGN.md section 25, "Row actions"). */
export function RowActions({ children }: { children: ReactNode }) {
  return <div className="row-actions">{children}</div>;
}

/** A row action that leads to a page. Its tooltip is `label`, its name adds the `subject` of the row. */
export function RowActionLink({
  href,
  icon,
  label,
  subject,
}: {
  href: string;
  icon: PhosphorIcon;
  label: string;
  subject: string;
}) {
  return (
    <Link href={href} data-tip={label} className={roundButtonClass("plain")}>
      <Icon icon={icon} />
      <span className="sr-only">
        {label} {subject}
      </span>
    </Link>
  );
}
