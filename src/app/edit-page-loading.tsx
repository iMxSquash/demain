import type { ReactNode } from "react";

import { SURFACE_CARD_CLASS } from "../components/card-class";
import { PageHeaderSkeleton } from "../components/page-header";
import { FormLoading } from "./form-loading";

/** An edit page while its title and its form wait for the database. */
export function EditPageLoading({ back, fieldCount }: { back: ReactNode; fieldCount: number }) {
  return (
    <>
      <PageHeaderSkeleton back={back} />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <FormLoading count={fieldCount} />
      </div>
    </>
  );
}
