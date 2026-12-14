import styles from "./round-button.module.css";

export type RoundButtonKind = "glass" | "filled";

/**
 * The classes of a round icon button, for a link or a button. A plain module, not a client one,
 * so a server component can call it (`buttonClass` lives in a client module).
 */
export function roundButtonClass(kind: RoundButtonKind): string {
  return `${styles.round} ${styles[kind]}`;
}
