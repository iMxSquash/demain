import { ArrowUpRight } from "@phosphor-icons/react/ssr";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { Icon } from "../../components/icon";
import { SkeletonBlock, SkeletonRegion } from "../../components/skeleton";
import { readUncategorizedCount } from "../categories/uncategorized-count";
import { readDueCount } from "../planned/due-count";
import { readRequestDay } from "./request-day";
import { VARIANT_STYLES, type HomeVariant } from "./variant";

export async function HomeShortcuts({ variant }: { variant: HomeVariant }) {
  const styles = VARIANT_STYLES[variant];
  const { today } = await readRequestDay();
  const [t, uncategorized, due] = await Promise.all([
    getTranslations("home"),
    readUncategorizedCount(),
    readDueCount(today),
  ]);
  const items = [
    {
      href: "/categories",
      count: uncategorized,
      label: t("toCategorize", { count: uncategorized }),
    },
    { href: "/planned/due", count: due, label: t("toPay", { count: due }) },
  ];

  return (
    <>
      {items.map((item) =>
        item.count > 0 ? (
          <Link
            key={item.href}
            href={item.href}
            className={`glass motion-press ${styles.shortcut}`}
          >
            <span>{item.label}</span>
            <span className={styles.shortcutArrow} aria-hidden="true">
              <Icon icon={ArrowUpRight} />
            </span>
          </Link>
        ) : (
          <p key={item.href} className={`glass ${styles.shortcut}`}>
            {item.label}
          </p>
        ),
      )}
    </>
  );
}

export function ShortcutsSkeleton({ variant, label }: { variant: HomeVariant; label: string }) {
  const styles = VARIANT_STYLES[variant];
  return (
    <SkeletonRegion label={label} className={styles.shortcutsSkeleton}>
      <SkeletonBlock className={`rounded-capsule ${styles.shortcutSkeleton}`} />
      <SkeletonBlock className={`rounded-capsule ${styles.shortcutSkeleton}`} />
    </SkeletonRegion>
  );
}
