import type { ReactNode } from "react";

// Content widths of 640, 960 and 1376 px (DESIGN.md section 25), plus the two 32 px edges.
const WIDTH_CLASS = {
  narrow: "max-w-[704px]",
  default: "max-w-[1024px]",
  wide: "max-w-[1440px]",
} as const;

/**
 * The frame of an inner page: it renders the only `main`, its width and the space between its cards.
 * The room under the last block comes from `AppShell`, so a page without the shell has none. The
 * compact rules are media queries: signed out, there is no `frame` container to query.
 */
export function Page({
  width = "default",
  children,
}: {
  /** Narrow for forms and settings, wide for tables, the calendar and simulations. */
  width?: keyof typeof WIDTH_CLASS | undefined;
  children: ReactNode;
}) {
  return (
    <main
      className={`mx-auto flex w-full flex-col gap-6 px-8 max-[761px]:gap-4 max-[761px]:px-4 ${WIDTH_CLASS[width]}`}
    >
      {children}
    </main>
  );
}
