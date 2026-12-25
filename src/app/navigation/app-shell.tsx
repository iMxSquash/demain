import { getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  ArrowsLeftRight,
  CalendarBlank,
  CalendarCheck,
  ChartLine,
  GearSix,
  Plus,
  SquaresFour,
  UploadSimple,
  Wallet,
} from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

import { Icon } from "../../components/icon";
import { Logo } from "../../components/logo";
import { roundButtonClass } from "../../components/round-button";
import { TooltipEscape } from "../../components/tooltip-escape";
import { AmountsToggle } from "../amounts/amounts-toggle";
import { ThemeToggle } from "../theme/theme-toggle";
import { ADD_TRANSACTION_PATH } from "../transactions/add-transaction-layout";
import styles from "./app-shell.module.css";
import { NavLink } from "./nav-link";

// One capsule for every width (DESIGN.md section 22, "Navigation"). Under 961 px it keeps the
// items that are not `wideOnly`; the other pages stay in the More list of /settings.
const TABS = [
  { href: "/dashboard", key: "overview", icon: SquaresFour },
  { href: "/calendar", key: "calendar", icon: CalendarBlank },
  { href: "/transactions", key: "transactions", icon: ArrowsLeftRight, wideOnly: true },
  { href: "/accounts", key: "accounts", icon: Wallet },
  { href: "/imports", key: "imports", icon: UploadSimple, wideOnly: true },
  { href: "/planned", key: "planned", icon: CalendarCheck, wideOnly: true },
  { href: "/simulations", key: "simulations", icon: ChartLine },
] as const;

const SETTINGS_HREF = "/settings";

/** The gear, with a dot while an update waits. The dot is for the eye: the link says it in words. */
function SettingsIcon({ hasUpdate }: { hasUpdate: boolean }) {
  return (
    <span className={styles.settingsIcon}>
      <Icon icon={GearSix} />
      {hasUpdate ? <span className={styles.updateDot} aria-hidden="true" /> : null}
    </span>
  );
}

/**
 * The frame of every signed-in page: a transparent top bar, the content, then one floating glass
 * capsule, in that reading order. A container query on the frame adapts both to the room given.
 * Settings has two links: in the capsule from 961 px, in the top bar below.
 */
export async function AppShell({
  amountsHidden,
  hasUpdate,
  children,
}: {
  amountsHidden: boolean;
  hasUpdate: boolean;
  children: ReactNode;
}) {
  const t = await getTranslations("navigation");
  const settingsLabel = t(hasUpdate ? "settingsWithUpdate" : "settings");

  return (
    <div className={styles.frame}>
      <TooltipEscape />
      <header className={styles.bar}>
        <NavLink href="/" className={styles.logo}>
          <Logo label={t("home")} />
        </NavLink>
        <div className={styles.actions}>
          <AmountsToggle
            hidden={amountsHidden}
            label={t(amountsHidden ? "showAmounts" : "hideAmounts")}
          />
          <ThemeToggle label={t("darkTheme")} />
          <div className={styles.narrowOnly}>
            <NavLink
              href={SETTINGS_HREF}
              aria-label={settingsLabel}
              className={roundButtonClass("glass")}
            >
              <SettingsIcon hasUpdate={hasUpdate} />
            </NavLink>
          </div>
          {/* No scroll: the flow opens in a dialog over this page, which stays where it was. */}
          <Link
            href={ADD_TRANSACTION_PATH}
            scroll={false}
            className={`${roundButtonClass("filled")} ${styles.add}`}
          >
            <Icon icon={Plus} />
            <span className={styles.addLabel}>{t("addTransaction")}</span>
          </Link>
        </div>
      </header>
      <div className={styles.content}>{children}</div>
      <nav aria-label={t("label")} className={`${styles.nav} glass`}>
        <ul className={styles.items}>
          {TABS.map((tab) => (
            <li key={tab.href} className={"wideOnly" in tab ? styles.wideOnly : undefined}>
              <NavLink href={tab.href} className={`${styles.item} motion-press`}>
                <Icon icon={tab.icon} />
                <span>{t(tab.key)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        <div className={`${styles.end} ${styles.wideOnly}`}>
          <span className={styles.divider} aria-hidden="true" />
          <NavLink
            href={SETTINGS_HREF}
            aria-label={settingsLabel}
            className={`${styles.item} ${styles.settings} motion-press`}
          >
            <SettingsIcon hasUpdate={hasUpdate} />
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
