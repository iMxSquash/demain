/** Horizontal 2 px progress bar drawn in SVG so no inline style attribute is needed under CSP. */
export function Meter({
  percent,
  label,
  className = "",
}: {
  percent: number;
  label: string;
  /** Its width. */
  className?: string;
}) {
  const fill = Math.max(0, Math.min(100, percent));

  return (
    <svg
      role="img"
      aria-label={label}
      height={2}
      className={`block flex-none ${className}`.trimEnd()}
    >
      <rect width="100%" height={2} className="fill-border-glass" />
      <rect width={`${fill}%`} height={2} className="fill-text" />
    </svg>
  );
}
