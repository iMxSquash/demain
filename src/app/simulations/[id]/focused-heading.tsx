"use client";

import { useEffect, useRef, type ComponentProps } from "react";

import { PageHeader } from "../../../components/page-header";

/**
 * The title row of a validated scenario. Its `h1` takes the focus when the page opens, as after the
 * validation redirects here (DESIGN section 20, "Result"), so a screen reader starts on it.
 */
export function FocusedHeading(props: Omit<ComponentProps<typeof PageHeader>, "titleRef">) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return <PageHeader {...props} titleRef={headingRef} />;
}
