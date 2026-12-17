import type { ReactNode } from "react";

import { RoundLink } from "../../components/round-link";
import styles from "./dashboard.module.css";

export function CardHeading({
  titleId,
  link,
  children,
}: {
  titleId: string;
  link: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <div className={styles.cardHeading}>
      <h2 id={titleId} className="text-title font-regular">
        {children}
      </h2>
      <RoundLink href={link.href} label={link.label} />
    </div>
  );
}
