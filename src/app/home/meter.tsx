import styles from "./home.module.css";

/** Horizontal 2 px progress bar drawn in SVG so no inline style attribute is needed under CSP. */
export function Meter({
  percent,
  label,
  className,
}: {
  percent: number;
  label: string;
  className?: string;
}) {
  const fill = Math.max(0, Math.min(100, percent));

  return (
    <svg
      role="img"
      aria-label={label}
      height={2}
      className={className ? `${styles.meter} ${className}` : styles.meter}
    >
      <rect width="100%" height={2} className={styles.meterTrack} />
      <rect width={`${fill}%`} height={2} className={styles.meterFill} />
    </svg>
  );
}
