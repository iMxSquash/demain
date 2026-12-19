import type { ReactNode } from "react";

import { Page } from "../components/page";
import { PageHeader } from "../components/page-header";

/**
 * The error and not-found pages (DESIGN.md section 25, "System pages"): 16 px between their lines.
 * `data-system-page` makes `AppShell` hide the capsule and the room it needs.
 */
export function SystemPage({
  kind,
  title,
  body,
  children,
}: {
  /** The 13 px line that says what kind of page it is. */
  kind: ReactNode;
  title: string;
  body: string;
  /** The one action. */
  children: ReactNode;
}) {
  return (
    <div data-system-page="">
      <Page width="narrow">
        <PageHeader
          title={title}
          back={<p className="mt-10 mb-2 flex items-center gap-1.5 text-caption">{kind}</p>}
        >
          <div className="mt-2 flex flex-col items-start gap-4">
            {/* 60 characters a line at most: in Outfit the average letter is much narrower than `ch`. */}
            <p className="max-w-[40ch] text-text-muted">{body}</p>
            {children}
          </div>
        </PageHeader>
      </Page>
    </div>
  );
}
