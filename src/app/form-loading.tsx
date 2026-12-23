import { useTranslations } from "next-intl";

import { SkeletonFields, SkeletonRegion } from "../components/skeleton";

/** A form while its data loads: `count` fields and the submit button. */
export function FormLoading({ count }: { count: number }) {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("form")}>
      <SkeletonFields count={count} />
    </SkeletonRegion>
  );
}
