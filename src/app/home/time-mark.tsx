import styles from "./home.module.css";

/** The "Today ✱ Month end" reading marker above the headline balance (DESIGN.md section 23). */
export function TimeMark({ today, monthEnd }: { today: string; monthEnd: string }) {
  return (
    <div className={styles.timeMark}>
      <span>{today}</span>
      <svg className={styles.star} viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M10 1v18M17.79 5.5 2.21 14.5M17.79 14.5 2.21 5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <span>{monthEnd}</span>
    </div>
  );
}
