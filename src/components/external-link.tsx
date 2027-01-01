import { useTranslations } from "next-intl";
import type { ReactNode, Ref } from "react";

import { buttonClass, type ButtonVariant } from "./button-class";

/** A link to another website, drawn as a button: it opens in a new tab and says so. */
export function ExternalLink({
  href,
  variant,
  ref,
  children,
}: {
  href: string;
  variant: ButtonVariant;
  ref?: Ref<HTMLAnchorElement>;
  children: ReactNode;
}) {
  const t = useTranslations("common");

  return (
    <a
      ref={ref}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${buttonClass(variant)} text-center whitespace-normal!`}
    >
      {children} {t("newTab")}
    </a>
  );
}
