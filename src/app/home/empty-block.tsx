import type { ReactNode } from "react";

import home from "./home.module.css";

/** What a block of Home or Overview says when it is empty, then the button that fills it. */
export function EmptyBlock({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <div className={home.emptyBlock}>
      <p className={home.emptyText}>{children}</p>
      {action}
    </div>
  );
}
