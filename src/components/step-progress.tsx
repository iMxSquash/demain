"use client";

import { m } from "motion/react";
import { useTranslations } from "next-intl";

import { useMotion } from "../app/motion-provider";
import { useIsHydrated } from "./use-is-hydrated";

interface StepProgressProps {
  /** From 1. */
  step: number;
  count: number;
}

/**
 * The segmented progress bar (DESIGN sections 10 and 27: 4 px, 4 px apart, radius 2 px) and the
 * polite "Step N of M". The bar is hidden from assistive technology: the text carries the same
 * information. The server draws plain spans: a Motion component would put a style in the HTML,
 * which the CSP refuses.
 */
export function StepProgress({ step, count }: StepProgressProps) {
  const t = useTranslations("common");
  const motion = useMotion();
  const isHydrated = useIsHydrated();

  return (
    <div>
      <div aria-hidden="true" className="grid auto-cols-fr grid-flow-col gap-1">
        {Array.from({ length: count }, (_, index) => index + 1).map((segment) => (
          <span key={segment} className="h-1 overflow-hidden rounded-[2px] bg-control">
            {isHydrated ? (
              // `initial={false}`: only a step reached after the page is shown is animated.
              <m.span
                className="block h-full origin-left bg-primary"
                initial={false}
                animate={{ scaleX: segment <= step ? 1 : 0 }}
                transition={{ duration: motion.duration.step, ease: motion.ease.slide }}
              />
            ) : (
              <span className={segment <= step ? "block h-full bg-primary" : undefined} />
            )}
          </span>
        ))}
      </div>
      <p aria-live="polite" className="mt-3 text-caption text-text-muted">
        {t("stepOf", { current: step, total: count })}
      </p>
    </div>
  );
}
