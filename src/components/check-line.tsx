import { CheckCircle } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { Icon } from "./icon";

/** Something that holds, told in plain text behind a check. */
export function CheckLine({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={`flex items-start gap-3 ${className}`}>
      <span className="mt-px shrink-0">
        <Icon icon={CheckCircle} />
      </span>
      <span className="min-w-0">{children}</span>
    </p>
  );
}
