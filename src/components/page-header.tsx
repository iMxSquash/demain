import type { ReactNode, Ref } from "react";

import { SkeletonLine } from "./skeleton";

/** The introduction of a page, under its title. */
export const INTRO_CLASS = "max-w-[60ch] text-text-muted";

const ROW_CLASS = "flex flex-col gap-2 py-2";
// With the 8 px of the row and the 24 or 16 px gap of `Page`: 20 px under the row at every width.
const COMPACT_CLASS = "-mb-3 max-[761px]:-mb-1";
const PHONE_TITLE_CLASS = "max-[761px]:text-[1.75rem]/8";

interface PageHeaderProps {
  title: string;
  /** For a page that focuses its h1 or links to it. */
  id?: string;
  /** For a page that focuses its title from code: it then takes the focus without a ring. */
  titleRef?: Ref<HTMLHeadingElement>;
  /** The same for a page drawn on the server, which has no ref: code finds the title by its `id`. */
  takesFocus?: boolean;
  /** The line above the title: a `BackLink` when the page has a parent. */
  back?: ReactNode;
  /** Secondary then primary. */
  actions?: ReactNode;
  /** One icon button that stays at the right of the title at every width. */
  iconAction?: ReactNode;
  /** A page split in two columns: the introduction beside the title, 20 px under the row (DESIGN.md section 29). */
  isCompact?: boolean;
  /** Under the title row, or beside the title when `isCompact`, such as an introduction. */
  children?: ReactNode;
}

/**
 * The title row of an inner page (DESIGN.md section 25), first child of `Page`: its 8 px at the
 * bottom and the gap of `Page` make the 32 px under the row, 24 px under 761 px.
 */
export function PageHeader({
  title,
  id,
  titleRef,
  takesFocus = false,
  back,
  actions,
  iconAction,
  isCompact = false,
  children,
}: PageHeaderProps) {
  const isFocusable = takesFocus || titleRef !== undefined;

  return (
    <header className={`${ROW_CLASS} ${isCompact ? COMPACT_CLASS : ""}`}>
      {back}
      <div
        className={`flex gap-x-6 ${isCompact ? "flex-wrap items-baseline gap-y-2" : `justify-between gap-y-4 ${iconAction ? "items-center" : "flex-wrap items-end max-[761px]:flex-col max-[761px]:items-start"}`}`}
      >
        <h1
          id={id}
          ref={titleRef}
          tabIndex={isFocusable ? -1 : undefined}
          className={`min-w-0 text-heading font-light wrap-anywhere ${PHONE_TITLE_CLASS} ${isFocusable ? "outline-none" : ""}`}
        >
          {title}
        </h1>
        {iconAction ? <div className="row-actions">{iconAction}</div> : null}
        {actions ? (
          <div className="flex flex-wrap items-center gap-3 max-[761px]:w-full">{actions}</div>
        ) : null}
        {isCompact ? children : null}
      </div>
      {isCompact ? null : children}
    </header>
  );
}

/** The title row while the title waits for the data: the back link already works. */
export function PageHeaderSkeleton({ back, children }: { back: ReactNode; children?: ReactNode }) {
  return (
    <div className={`skeleton-ground ${ROW_CLASS}`}>
      {back}
      <SkeletonLine size="heading" width="1/3" className={PHONE_TITLE_CLASS} />
      {children}
    </div>
  );
}
