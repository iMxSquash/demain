import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  /** For a page that focuses its h1 or links to it. */
  id?: string;
  /** The line above the title: a `BackLink` when the page has a parent. */
  back?: ReactNode;
  /** Secondary then primary. */
  actions?: ReactNode;
  /** Under the title row, such as an introduction. */
  children?: ReactNode;
}

/**
 * The title row of an inner page (DESIGN.md section 25), first child of `Page`: its 8 px at the
 * bottom and the gap of `Page` make the 32 px under the row, 24 px under 761 px.
 */
export function PageHeader({ title, id, back, actions, children }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-2 py-2">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 max-[761px]:flex-col max-[761px]:items-start">
        <h1 id={id} className="text-heading font-light max-[761px]:text-[1.75rem]/8">
          {title}
        </h1>
        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>
      {children}
    </header>
  );
}
