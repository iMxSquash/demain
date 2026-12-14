import { Moon, Sun } from "@phosphor-icons/react/ssr";

import { Icon } from "../../components/icon";
import { roundButtonClass } from "../../components/round-button";
import { setThemeAction } from "./actions";
import styles from "./theme-toggle.module.css";

const BUTTON_CLASS = roundButtonClass("glass");

/**
 * The theme button of the top bar (DESIGN.md section 22, "Theme"): a two-state toggle that posts
 * the opposite of the theme on screen. CSS shows the button that matches the theme, so it needs no
 * script and no cookie read. System stays in Settings, Appearance.
 */
export function ThemeToggle({ label }: { label: string }) {
  return (
    <form action={setThemeAction} className={styles.form}>
      <button
        type="submit"
        name="theme"
        value="light"
        aria-pressed="true"
        aria-label={label}
        className={`${BUTTON_CLASS} ${styles.toLight}`}
      >
        <Icon icon={Moon} />
      </button>
      <button
        type="submit"
        name="theme"
        value="dark"
        aria-pressed="false"
        aria-label={label}
        className={`${BUTTON_CLASS} ${styles.toDark}`}
      >
        <Icon icon={Sun} />
      </button>
    </form>
  );
}
