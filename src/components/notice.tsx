import { Warning, WarningCircle } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Icon } from "./icon";

const TONE = {
  warning: { icon: Warning, color: "text-warning", label: "warningLabel" },
  error: { icon: WarningCircle, color: "text-negative", label: "errorLabel" },
} as const;

/** A control-tinted panel inside a card (DESIGN.md section 25, "Notices"). */
export const CONTROL_PANEL_CLASS = "rounded-control bg-control px-4 py-3.5 text-text";

/** The box of a notice, for a confirmation that has no opening word. */
export const NOTICE_BOX_CLASS = `flex items-start gap-3 ${CONTROL_PANEL_CLASS}`;

interface NoticeProps {
  children: ReactNode;
  /** An error is announced at once (`role="alert"`). */
  tone?: keyof typeof TONE;
  /** Lets a control point at the notice with `aria-describedby`. */
  id?: string;
  /** Layout only (for example `max-w-prose`). */
  className?: string;
  /** The word that opens it, the one of its tone by default ("Problem:" for a modification, DESIGN 19). */
  label?: string;
}

/**
 * A warning or an error (DESIGN section 25, "Notices"). A word opens it, so the meaning never rests
 * on the colour alone. A warning is static text: a caller that adds one after the page loaded puts
 * it inside its own live region.
 */
export function Notice({ children, tone = "warning", id, className = "", label }: NoticeProps) {
  const t = useTranslations("common");
  const { icon, color, label: defaultLabel } = TONE[tone];

  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : undefined}
      className={`${NOTICE_BOX_CLASS} ${className}`}
    >
      <span className={`mt-px shrink-0 ${color}`}>
        <Icon icon={icon} />
      </span>
      <p className="min-w-0">
        <strong className={`font-medium ${color}`}>{label ?? t(defaultLabel)}</strong> {children}
      </p>
    </div>
  );
}
