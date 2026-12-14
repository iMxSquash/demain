import styles from "./round-button.module.css";

/**
 * The classes of a round icon button, for a link or a button (DESIGN.md sections 22 and 25). Glass
 * floats (the top bar), filled is the add button, plain sits inside a card, a field or a list;
 * `negative` is the tone of Delete and Archive. A plain module, not a client one, so a server
 * component can call it.
 */
export function roundButtonClass(
  kind: "glass" | "filled" | "plain",
  tone: "neutral" | "negative" = "neutral",
): string {
  const toneClass = tone === "negative" ? ` ${styles.negative}` : "";
  return `${styles.round} ${styles[kind]}${toneClass} motion-press${kind === "glass" ? " glass" : ""}`;
}

/** The round link of a card (section 25, "Card links"): 36 px seen, a 44 px hit area. */
export const ROUND_LINK_CLASS = `${styles.roundLink} motion-press`;
