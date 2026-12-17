"use client";

import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { Amount } from "../components/amount";
import { Disclosure } from "../components/disclosure";
import { moveCursor } from "./cursor";
import styles from "./month-end-chart.module.css";
import {
  buildMonthEndGeometry,
  currentMonthIndex,
  DEFAULT_HORIZON,
  HORIZONS,
  visibleMonthEnd,
  type Horizon,
  type MonthEndData,
  type MonthEndLane,
} from "./month-end-geometry";
import { monthEndKindLabel, MonthEndTable, type MonthEndTableText } from "./month-end-table";
import { textWidth, useFontsReady } from "./text-measure";
import { monthAt, tooltipLeft } from "./trajectory-geometry";
import { FALLBACK_WIDTH, useElementHeight, useElementWidth } from "./use-element-width";

type MonthEndChartVariant = "home" | "overview";

export interface MonthEndChartText extends MonthEndTableText {
  hint: string;
  horizon: string;
  horizonOptions: Record<Horizon, string>;
  today: string;
  label: string;
  tableToggle: string;
  empty: string;
  unconverted: string;
}

export interface MonthEndChartProps {
  variant: MonthEndChartVariant;
  titleId: string;
  data: MonthEndData & { unconverted: string[] };
  text: MonthEndChartText;
}

const cx = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ");

const LANE_ORDER: readonly MonthEndLane[] = ["savings", "checking"];
const FALLBACK_HEIGHT: Record<MonthEndChartVariant, number> = { home: 340, overview: 200 };
const PILL = { initialWidth: 76, padding: 20, y: 2, height: 25, rx: 12.5, textY: 19 };
const TODAY_RULE_TOP = 27;
const MARKER_RADIUS = 4;

interface MonthEndPlotProps {
  variant: MonthEndChartVariant;
  shown: MonthEndData;
  horizon: Horizon;
  animatePlanned: boolean;
  text: MonthEndChartText;
}

function MonthEndPlot({ variant, shown, horizon, animatePlanned, text }: MonthEndPlotProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const todayTextRef = useRef<SVGTextElement>(null);
  const width = useElementWidth(plotRef, FALLBACK_WIDTH);
  const height = useElementHeight(plotRef, FALLBACK_HEIGHT[variant]);
  const fontsReady = useFontsReady();
  const [cursor, setCursor] = useState<number | null>(null);
  const [pillWidth, setPillWidth] = useState(PILL.initialWidth);

  const lastIndex = shown.months.length - 1;
  const currentMonth = currentMonthIndex(shown);
  // Clamped on read so shortening the horizon never leaves the cursor past the last month.
  const reading = cursor === null ? null : Math.min(cursor, lastIndex);
  const markerIndex = reading ?? currentMonth;

  const geometry = useMemo(
    () => buildMonthEndGeometry(shown, { width, height }),
    [shown, width, height],
  );
  const hasTodayRule = geometry.todayX !== null;

  useLayoutEffect(() => {
    const measured = textWidth(todayTextRef.current);
    if (measured > 0) setPillWidth(measured + PILL.padding);
  }, [text.today, fontsReady, hasTodayRule]);

  // Written directly after render so the tooltip stays inside the plot without a second render
  // and without a JSX style attribute, which the CSP blocks.
  useLayoutEffect(() => {
    const panel = tipRef.current;
    if (panel === null || reading === null) return;
    const x = geometry.xs[reading] ?? geometry.left;
    panel.style.left = `${tooltipLeft({ from: x, to: x }, panel.offsetWidth, width)}px`;
  }, [reading, geometry, width]);

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === "Escape") {
      setCursor(null);
      return;
    }
    const next = moveCursor(event.key, reading ?? currentMonth, lastIndex);
    if (next === null) return;
    event.preventDefault();
    setCursor(next);
  }

  function pointerMonth(event: PointerEvent<SVGSVGElement>): number {
    return monthAt(geometry, event.clientX - event.currentTarget.getBoundingClientRect().left);
  }

  const pillX =
    geometry.todayX === null
      ? 0
      : Math.min(Math.max(geometry.todayX - pillWidth / 2, 0), Math.max(0, width - pillWidth));
  const plotClass = cx(styles.plot, variant === "home" ? styles.plotHome : styles.plotOverview);

  return (
    <div ref={plotRef} className={plotClass}>
      {/* Interactive chart image: focusable for arrow-key month reading (DESIGN.md section 22). */}
      <svg
        role="img"
        aria-label={text.label}
        tabIndex={0}
        width={width}
        height={height}
        className={styles.svg}
        onKeyDown={handleKeyDown}
        onFocus={() => setCursor(reading ?? currentMonth)}
        onBlur={() => setCursor(null)}
        onPointerMove={(event) => setCursor(pointerMonth(event))}
        onPointerDown={(event) => setCursor(pointerMonth(event))}
        onPointerLeave={(event) => {
          // Lifting a finger also leaves: the month just tapped must stay read.
          if (event.pointerType !== "touch" && !event.currentTarget.matches(":focus")) {
            setCursor(null);
          }
        }}
        onPointerCancel={() => setCursor(null)}
      >
        {LANE_ORDER.map((id) => (
          <line
            key={id}
            x1={geometry.left}
            x2={geometry.right}
            y1={geometry.lanes[id].baseline}
            y2={geometry.lanes[id].baseline}
            className={styles.baseline}
          />
        ))}

        {LANE_ORDER.map((id) => {
          const path = geometry.lanes[id].realPath;
          return path === "" ? null : (
            <path key={id} d={path} className={cx(styles.curve, styles[id])} />
          );
        })}

        {hasTodayRule ? (
          <g key={horizon} className={animatePlanned ? styles.plannedFade : undefined}>
            {LANE_ORDER.map((id) => {
              const path = geometry.lanes[id].plannedPath;
              return path === "" ? null : (
                <path key={id} d={path} className={cx(styles.curve, styles.planned, styles[id])} />
              );
            })}
          </g>
        ) : null}

        {geometry.todayX !== null ? (
          <>
            <line
              x1={geometry.todayX}
              x2={geometry.todayX}
              y1={TODAY_RULE_TOP}
              y2={geometry.lanes.checking.baseline}
              className={styles.todayRule}
            />
            <rect
              x={pillX}
              y={PILL.y}
              width={pillWidth}
              height={PILL.height}
              rx={PILL.rx}
              className={styles.todayPill}
            />
            <text ref={todayTextRef} x={pillX + pillWidth / 2} y={PILL.textY} textAnchor="middle">
              {text.today}
            </text>
          </>
        ) : null}

        {LANE_ORDER.map((id) => {
          const lane = geometry.lanes[id];
          const series = shown.series.find((entry) => entry.id === id);
          return (
            <g key={id}>
              <circle
                cx={geometry.left + 7}
                cy={lane.nameY - 4}
                r={MARKER_RADIUS}
                className={cx(styles.dot, styles[id])}
              />
              <text x={geometry.left + 18} y={lane.nameY} className={styles.laneName}>
                {series?.label}
              </text>
            </g>
          );
        })}

        {LANE_ORDER.map((id) => {
          const point = geometry.lanes[id].points[markerIndex];
          return point === undefined ? null : (
            <circle
              key={id}
              cx={point.x}
              cy={point.y}
              r={MARKER_RADIUS}
              className={cx(styles.dot, styles[id])}
            />
          );
        })}

        {geometry.labelIndexes.map((index) => {
          const month = shown.months[index];
          const x = geometry.xs[index];
          if (month === undefined || x === undefined) return null;
          return (
            <text key={month.key} x={x} y={height - 4} textAnchor="middle">
              {month.tickLabel}
            </text>
          );
        })}
      </svg>

      {/* Sibling of the SVG because role="img" hides SVG children from assistive technology. */}
      <div role="status" aria-live="polite">
        {reading === null ? null : (
          <div ref={tipRef} className={cx("glass", styles.tooltip)}>
            <p className={styles.tooltipMonth}>
              {shown.months[reading]?.label} · {monthEndKindLabel(reading, shown.todayIndex, text)}
            </p>
            {shown.series.map((entry) => (
              <div key={entry.id} className={styles.tooltipRow}>
                <span className={styles.tooltipLabel}>{entry.label}</span>
                <span className={styles.tooltipValue}>
                  <Amount>{entry.valueLabels[reading]}</Amount>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Stacked two-lane month-end balance chart for Home and Overview (DESIGN.md section 22).
 * Renders no card chrome: the page supplies its section card.
 */
export function MonthEndChart({ variant, titleId, data, text }: MonthEndChartProps) {
  const horizonName = useId();
  const [horizon, setHorizon] = useState<Horizon>(DEFAULT_HORIZON);
  const [hasChangedHorizon, setHasChangedHorizon] = useState(false);

  const isEmpty = data.months.length === 0;
  const hasPlanned = !isEmpty && data.months.length > data.todayIndex + 1;
  const shown = useMemo(() => visibleMonthEnd(data, horizon), [data, horizon]);

  const headerClass = cx(
    styles.header,
    variant === "home" ? styles.headerHome : styles.headerOverview,
  );
  const hintClass = cx(
    variant === "home" ? "text-body" : "text-caption",
    "text-text-muted",
    variant === "home" ? styles.hintHome : styles.hintOverview,
  );

  return (
    <>
      <div className={headerClass}>
        <h2
          id={titleId}
          className={variant === "home" ? "section-title" : "text-title font-regular"}
        >
          {text.title}
        </h2>
        {hasPlanned ? (
          <fieldset className={styles.horizonFieldset}>
            <legend className="sr-only">{text.horizon}</legend>
            <div className={cx("segmented", styles.horizon)}>
              {HORIZONS.map((option) => (
                <label key={option}>
                  <input
                    type="radio"
                    name={horizonName}
                    value={option}
                    checked={option === horizon}
                    onChange={() => {
                      setHorizon(option);
                      setHasChangedHorizon(true);
                    }}
                  />
                  {text.horizonOptions[option]}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
      </div>

      {isEmpty ? null : <p className={hintClass}>{text.hint}</p>}

      {data.unconverted.length > 0 ? (
        <p role="status" className="mb-3 text-caption text-text-muted">
          {text.unconverted}
        </p>
      ) : null}

      {isEmpty ? (
        <p className="mt-4 text-body text-text-muted">{text.empty}</p>
      ) : (
        <>
          <MonthEndPlot
            variant={variant}
            shown={shown}
            horizon={horizon}
            animatePlanned={hasChangedHorizon}
            text={text}
          />
          <div className={variant === "home" ? "mt-4" : styles.valuesOverview}>
            <Disclosure summary={text.tableToggle} edges={variant === "home" ? "both" : "top"}>
              {/* Not a region: the section of the page already is one, with this name. */}
              <div role="group" aria-label={text.title} tabIndex={0} className="overflow-x-auto">
                <MonthEndTable data={shown} text={text} />
              </div>
            </Disclosure>
          </div>
        </>
      )}
    </>
  );
}
