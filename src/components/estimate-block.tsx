import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";

/** The dashed outline of an estimate, for a group that writes its own title. */
export const ESTIMATE_FRAME_CLASS =
  "rounded-control border border-dashed border-border-control p-4";

/**
 * The estimate signal (DESIGN.md section 29): a dashed outline means "not yet real". No visible tag
 * says so; the word is in the title for assistive technology. An outline without a fill, so that it
 * can sit in a card.
 */
export function EstimateBlock({
  title,
  figure,
  children,
}: {
  title: string;
  /** The estimated amount, when there is one to give. */
  figure?: ReactNode;
  /** The notes under it, one paragraph each. */
  children: ReactNode;
}) {
  const t = useTranslations("common");
  const titleId = useId();

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-estimate=""
      className={`flex flex-col gap-2 text-caption text-text-muted ${ESTIMATE_FRAME_CLASS}`}
    >
      <p id={titleId} className="text-body text-text">
        {title}
        <span className="sr-only">{t("estimateSuffix")}</span>
      </p>
      {figure === undefined ? null : <p className="text-title text-text">{figure}</p>}
      {children}
    </div>
  );
}
