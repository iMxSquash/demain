import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { buttonClass, type ButtonVariant } from "./button-class";

/** A link to another website, drawn as a button: it opens in a new tab and says so. */
export function ExternalLink({
  href,
  variant,
  children,
}: {
  href: string;
  variant: ButtonVariant;
  children: ReactNode;
}) {
  const t = useTranslations("common");

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${buttonClass(variant)} text-center whitespace-normal!`}
    >
      {children} {t("newTab")}
    </a>
  );
}
