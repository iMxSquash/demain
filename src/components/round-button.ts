import styles from "./round-button.module.css";

/**
 * The classes of a round icon button, for a link or a button. A plain module, not a client one,
 * so a server component can call it (`buttonClass` lives in a client module).
 */
export function roundButtonClass(kind: "glass" | "filled"): string {
  return `${styles.round} ${styles[kind]} motion-press${kind === "glass" ? " glass" : ""}`;
}
