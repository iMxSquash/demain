import styles from "./home.module.css";

/** Names the currencies left out of the figures above for lack of a rate; nothing when none is. */
export function UnconvertedNote({
  currencies,
  message,
}: {
  currencies: readonly string[];
  message: (names: string) => string;
}) {
  if (currencies.length === 0) return null;
  return (
    <p role="status" className={styles.unconverted}>
      {message(currencies.join(", "))}
    </p>
  );
}
