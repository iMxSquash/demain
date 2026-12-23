import { CaretDown } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { Icon } from "./icon";

const EDGE_CLASS = { both: "border-y", top: "border-t", none: "" } as const;

interface DisclosureProps {
  summary: ReactNode;
  /** Opens it from the server, for example to show a field the last submit rejected. */
  open?: boolean;
  /** "top" leaves the hairline under it out, when a button follows; "none" is alone in its card. */
  edges?: "both" | "top" | "none";
  children?: ReactNode;
}

/**
 * A native `details` between two divider hairlines (DESIGN section 25, "Disclosure"). It opens and
 * closes without JavaScript. The chevron and the content take their motion from the stylesheet,
 * which is instant under reduced motion. The chevron turns by a child selector: a disclosure can sit
 * inside another one.
 */
export function Disclosure({ summary, open, edges = "both", children }: DisclosureProps) {
  return (
    <details
      open={open}
      className={`${EDGE_CLASS[edges]} border-divider [&[open]>summary>span:last-child]:rotate-180`}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-body hover-fine:[&>span:last-child]:text-text [&::-webkit-details-marker]:hidden">
        {summary}
        <span
          aria-hidden="true"
          className="text-text-muted transition-transform [transition-duration:var(--motion-duration-enter)]"
        >
          <Icon icon={CaretDown} />
        </span>
      </summary>
      <div className={`motion-enter [--motion-offset:0px] pt-1 ${edges === "none" ? "" : "pb-5"}`}>
        {children}
      </div>
    </details>
  );
}
