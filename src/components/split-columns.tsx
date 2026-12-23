import type { ReactNode } from "react";

/**
 * A rail of 336 px beside the main column from a 1120 px page column, above it under that width
 * (DESIGN section 29, "Widths and composition"). The rail stays in view while the main column scrolls.
 */
export function SplitColumns({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-6 max-[761px]:gap-4 @min-[1120px]:grid-cols-[336px_minmax(0,1fr)]">
        <div className="min-w-0 @min-[1120px]:sticky @min-[1120px]:top-4">{rail}</div>
        <div className="flex min-w-0 flex-col gap-6 max-[761px]:gap-4">{children}</div>
      </div>
    </div>
  );
}
