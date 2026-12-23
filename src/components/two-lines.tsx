import type { ReactNode } from "react";

/** The name of a row over its facts, in the small muted text. */
export function TwoLines({
  title,
  facts,
  className = "",
  children,
}: {
  title: ReactNode;
  facts: ReactNode;
  className?: string;
  /** What comes under the facts. */
  children?: ReactNode;
}) {
  return (
    <span className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
      <span className="wrap-anywhere">{title}</span>
      <span className="text-caption text-text-muted">{facts}</span>
      {children}
    </span>
  );
}
