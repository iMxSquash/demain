import styles from "./simulation-chart.module.css";
import { SIMULATION_DASHES, SIMULATION_LINE_STYLES } from "./trajectory-types";

export const MARKER_RADIUS = { rest: 4.5, reading: 5.5 };

/** The class that sets `color` to the colour of a position (DESIGN.md section 29). */
export function seriesClass(position: number): string {
  return [styles.series1, styles.series2, styles.series3, styles.series4][position] ?? "";
}

/** Round markers only (owner): filled disc, ring, half-filled disc, ring with a dot. */
export function Marker({
  position,
  x,
  y,
  r,
}: {
  position: number;
  x: number;
  y: number;
  r: number;
}) {
  if (position === 0) return <circle cx={x} cy={y} r={r} className={styles.markerFill} />;
  const inner = r - 0.75;
  return (
    <g className={seriesClass(position)}>
      <circle cx={x} cy={y} r={inner} className={styles.markerRing} />
      {position === 2 ? (
        <path
          d={`M${x} ${y - inner}A${inner} ${inner} 0 0 0 ${x} ${y + inner}Z`}
          className={styles.markerFill}
        />
      ) : null}
      {position === 3 ? <circle cx={x} cy={y} r={1.6} className={styles.markerFill} /> : null}
    </g>
  );
}

/**
 * The line of a position and its marker, 34 by 12 px: it heads a simulation in the rail, the
 * indicators, the category groups and the tooltip, so each of them is also the legend.
 */
export function LineSample({ position }: { position: number }) {
  const style = SIMULATION_LINE_STYLES[position] ?? "solid";
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={34}
      height={12}
      className={`${styles.sample ?? ""} ${seriesClass(position)}`}
    >
      <line x1={1} x2={23} y1={6} y2={6} strokeDasharray={SIMULATION_DASHES[style]} />
      <Marker position={position} x={28.5} y={6} r={MARKER_RADIUS.rest} />
    </svg>
  );
}
