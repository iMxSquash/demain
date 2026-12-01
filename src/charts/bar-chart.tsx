"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";

import { formatAxisAmount } from "./axis-format";
import { barMonthAt, buildBarGeometry } from "./bar-chart-geometry";
import {
  assertBarData,
  BAR_PATTERNS,
  readBarMonth,
  shownPosition,
  type BarChartData,
  type BarPattern,
  type BarReadingText,
} from "./bar-chart-types";
import { fullWindow } from "./month-window";
import { useMonthReading, useMonthView, ZoomRow, type ZoomText } from "./month-zoom";
import styles from "./simulation-chart.module.css";
import { ellipsize, useFontsReady } from "./text-measure";
import { fillTemplate } from "./trajectory-types";
import { useElementWidth } from "./use-element-width";

export interface BarChartText extends ZoomText, BarReadingText {
  /** The tag on the blur. */
  estimate: string;
  /** Direct labels above and below zero. */
  income: string;
  expenses: string;
  /** Under the chart, every simulation grouped. */
  legendGrouped: string;
  /** Under the chart, one simulation shown. */
  legendSingle: string;
}

export interface BarChartProps extends BarChartData {
  /** Name of the chart: the plot's name adds the simulation shown and the months shown. */
  label: string;
  /** How to read and zoom the chart with the keyboard, read by assistive technology. */
  hint: string;
  currency: string;
  locale: string;
  text: BarChartText;
  /** The simulation drawn alone, its expenses hatched and the constant pace as ticks. Absent:
   * every simulation, grouped by month (owner, 30 Nov 2026). */
  shownId?: string;
}

// The plot and margins of diagram 1 (DESIGN.md section 20).
const TOP = 28;
const PLOT_HEIGHT = 280;
const BOTTOM = 36;
const HEIGHT = TOP + PLOT_HEIGHT + BOTTOM;
const LEFT = 52;
const RIGHT = { wide: 120, narrow: 108, below: 560 };
const FALLBACK_WIDTH = 640;
const MIN_LABEL_GAP = 52;
const AXIS_LABEL_OFFSET = 8;
const X_LABEL_BASELINE = 22;
const ESTIMATE_INSET = 8;
// "Income" sits under the Estimate tag, "Expenses" above the bottom of the plot.
const DIRECT_LABEL = { x: 8, income: 54, expenses: 10 };
// Names in the right margin: from 14 px under the top, 20 px apart, each after its swatch.
// A swatch sits on a chip of the cream of the blur, so it shows its bars as drawn there, in
// both themes.
const NAMES = { top: 14, gap: 20, x: 10, swatch: { width: 10, height: 12, chip: 2 }, text: 26 };
const BAND_RADIUS = 4;
const TIP = { gap: 12 };

// React ids are not valid in every `url(#...)` reference.
function svgId(id: string, suffix: string): string {
  return `${id.replace(/[^\w-]/g, "")}-${suffix}`;
}

/** How a bar or a swatch is painted: ink, a pattern on the cream ground, or the ground alone. */
function paint(pattern: BarPattern, patternId: (name: string) => string) {
  if (pattern === "solid") return { fill: "currentColor" };
  if (pattern === "hollow")
    return { className: `${styles.barOutline ?? ""} ${styles.barHollow ?? ""}` };
  return { fill: `url(#${patternId(pattern)})`, className: styles.barOutline };
}

/**
 * Diagram 2 of the comparison (DESIGN.md section 20): income above zero and expenses below, per
 * month, on the blur, since every month shown is simulated. By default every simulation is drawn,
 * its bars grouped by month and told apart by the pattern of its position and its name on the
 * right; with `shownId`, one simulation alone, its expenses hatched and the constant pace of each
 * month as ticks. The month axis zooms and pans as diagram 1; the data table keeps every month.
 */
export function BarChart({ label, hint, currency, locale, text, shownId, ...data }: BarChartProps) {
  assertBarData(data);
  const shown = shownPosition(data, shownId);
  const { months, simulations } = data;
  const count = months.length;

  const reactId = useId();
  const hintId = `${reactId}-hint`;
  const patternId = (name: string) => svgId(reactId, name);
  const plotRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<SVGTextElement>(null);
  const width = useElementWidth(plotRef, FALLBACK_WIDTH);
  const fontsReady = useFontsReady();

  const monthView = useMonthView(count);
  const { view, setView, cursor } = monthView;
  const named = shown === null ? simulations : simulations.slice(shown, shown + 1);
  const [names, setNames] = useState<string[]>(() => named.map((entry) => entry.label));

  const right = width < RIGHT.below ? RIGHT.narrow : RIGHT.wide;
  const geometry = buildBarGeometry({
    width,
    height: HEIGHT,
    margin: { top: TOP, right, bottom: BOTTOM, left: LEFT },
    series: simulations,
    shown,
    window: view,
    minLabelGap: MIN_LABEL_GAP,
  });
  const { plot, xs, slot } = geometry;
  const range = {
    from: months[view.first]?.label ?? "",
    to: months[view.last]?.label ?? "",
  };
  const nameRoom = right - (shown === null ? NAMES.text : NAMES.x) - ESTIMATE_INSET;

  // A name longer than the right margin ends with an ellipsis; the full name stays in its title.
  const nameKey = named.map((entry) => entry.label).join("\n");
  useLayoutEffect(() => {
    const measure = measureRef.current;
    if (measure === null) return;
    setNames(nameKey.split("\n").map((name) => ellipsize(measure, name, nameRoom)));
  }, [nameKey, nameRoom, fontsReady]);

  // The blur and the tooltip are HTML over the plot, placed after render through the CSSOM: the
  // content security policy forbids style attributes.
  useLayoutEffect(() => {
    const zone = zoneRef.current;
    if (zone === null) return;
    zone.style.left = `${plot.left}px`;
    zone.style.top = `${plot.top}px`;
    zone.style.width = `${Math.max(0, plot.right - plot.left)}px`;
    zone.style.height = `${plot.bottom - plot.top}px`;
  }, [plot]);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (tip === null || cursor === null) return;
    const x = (xs[cursor] ?? plot.left) + slot / 2;
    const after = x + TIP.gap;
    const left = after + tip.offsetWidth > width ? x - slot - TIP.gap - tip.offsetWidth : after;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${plot.top + ESTIMATE_INSET}px`;
  }, [cursor, xs, plot, slot, width]);

  const { zoomed, announced, panning, zoom, plotHandlers } = useMonthReading({
    ...monthView,
    count,
    plotRef,
    step: slot,
    monthAt: (x) => barMonthAt(geometry, view, x),
    // Every month is simulated: focus starts on the first month shown.
    startMonth: () => cursor ?? view.first,
    announcement: (index) => readBarMonth(data, index, shown, text).announcement,
  });

  const cursorShown = cursor !== null && cursor >= view.first && cursor <= view.last;
  const reading = cursorShown ? readBarMonth(data, cursor, shown, text) : null;
  const shownName = shown === null ? null : simulations[shown]?.label;
  const plotLabel = [label, shownName, fillTemplate(text.range, range)]
    .filter((part) => part !== null && part !== undefined)
    .join(", ");

  return (
    <div className={styles.root}>
      <ZoomRow
        label={label}
        view={view}
        count={count}
        range={range}
        panning={panning}
        text={text}
        onZoom={zoom}
        onShowAll={() => setView(fullWindow(count))}
      />

      <div
        ref={plotRef}
        role="group"
        aria-label={plotLabel}
        aria-describedby={hintId}
        tabIndex={0}
        className={styles.plot}
        data-zoomed={zoomed ? "" : undefined}
        {...plotHandlers}
      >
        {/* Every month shown is simulated: the blur fills the plot. */}
        <div ref={zoneRef} aria-hidden="true" className={`holo ${styles.zone ?? ""}`}>
          <span className={`${styles.estimate ?? ""} ${styles.estimateStart ?? ""}`}>
            {text.estimate}
          </span>
        </div>

        <svg
          aria-hidden="true"
          focusable="false"
          width={width}
          height={HEIGHT}
          className={styles.svg}
        >
          <defs>
            {/* 45 degrees: the expenses of the simulation shown. */}
            <pattern
              id={patternId("hatched")}
              width={4}
              height={4}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={4} height={4} className={styles.patternGround} />
              <line x1={0} y1={0} x2={0} y2={4} className={styles.patternLine} />
            </pattern>
            <pattern id={patternId("striped")} width={4} height={4} patternUnits="userSpaceOnUse">
              <rect width={4} height={4} className={styles.patternGround} />
              <line x1={0} y1={1} x2={4} y2={1} className={styles.patternLine} />
            </pattern>
            <pattern id={patternId("dotted")} width={4} height={4} patternUnits="userSpaceOnUse">
              <rect width={4} height={4} className={styles.patternGround} />
              <circle cx={2} cy={2} r={1} className={styles.patternDot} />
            </pattern>
          </defs>

          {geometry.yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={plot.left}
                x2={plot.right}
                y1={tick.y}
                y2={tick.y}
                className={tick.value === 0 ? styles.zeroInk : styles.gridInk}
              />
              <text
                x={plot.left - AXIS_LABEL_OFFSET}
                y={tick.y}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatAxisAmount(tick.value, currency, locale)}
              </text>
            </g>
          ))}

          <g className={styles.onBlur}>
            {cursorShown ? (
              <rect
                className={styles.band}
                x={(xs[cursor] ?? plot.left) - slot / 2}
                y={plot.top}
                width={slot}
                height={plot.bottom - plot.top}
                rx={BAND_RADIUS}
              />
            ) : null}
            {geometry.bars.map((bar) => (
              <path
                key={`${bar.position}-${bar.month}-${bar.flow}`}
                d={bar.path}
                data-bar={bar.flow}
                data-pattern={bar.pattern}
                {...paint(bar.pattern, patternId)}
              />
            ))}
            {geometry.ticks.map((tick) => (
              <line
                key={`${tick.month}-${tick.flow}`}
                data-tick={tick.flow}
                x1={tick.x1}
                x2={tick.x2}
                y1={tick.y}
                y2={tick.y}
                className={styles.tick}
              />
            ))}
            <text
              className={styles.directLabel}
              x={plot.left + DIRECT_LABEL.x}
              y={plot.top + DIRECT_LABEL.income}
            >
              {text.income}
            </text>
            <text
              className={styles.directLabel}
              x={plot.left + DIRECT_LABEL.x}
              y={plot.bottom - DIRECT_LABEL.expenses}
            >
              {text.expenses}
            </text>
          </g>

          {/* The simulations named in the right margin, on the card, each after a swatch of its
              bars when they are grouped, so a pattern is never read alone. */}
          <g className={`${styles.onCard ?? ""} ${styles.endName ?? ""}`}>
            {named.map((entry, rank) => {
              const y = plot.top + NAMES.top + rank * NAMES.gap;
              const textX = plot.right + (shown === null ? NAMES.text : NAMES.x);
              return (
                <g key={entry.id}>
                  {shown === null ? (
                    <g className={styles.onBlur}>
                      <rect
                        x={plot.right + NAMES.x - NAMES.swatch.chip}
                        y={y - NAMES.swatch.height / 2 - NAMES.swatch.chip}
                        width={NAMES.swatch.width + 2 * NAMES.swatch.chip}
                        height={NAMES.swatch.height + 2 * NAMES.swatch.chip}
                        rx={BAND_RADIUS}
                        className={styles.barHollow}
                      />
                      <rect
                        x={plot.right + NAMES.x}
                        y={y - NAMES.swatch.height / 2}
                        width={NAMES.swatch.width}
                        height={NAMES.swatch.height}
                        rx={1}
                        {...paint(BAR_PATTERNS[rank] ?? "solid", patternId)}
                      />
                    </g>
                  ) : null}
                  <text x={textX} y={y} dominantBaseline="middle">
                    {names[rank] ?? entry.label}
                    {names[rank] !== entry.label ? <title>{entry.label}</title> : null}
                  </text>
                </g>
              );
            })}
          </g>
          <text ref={measureRef} className={styles.measure} x={0} y={0} />

          {geometry.xTicks.map((tick) => (
            <text
              key={months[tick.index]?.key}
              x={tick.x}
              y={plot.bottom + X_LABEL_BASELINE}
              textAnchor={tick.anchor}
            >
              {months[tick.index]?.tickLabel}
            </text>
          ))}
        </svg>

        {reading === null ? null : (
          <div ref={tipRef} className={styles.tip}>
            <p className={styles.tipHead}>
              {reading.month} <span>{reading.kind}</span>
            </p>
            {reading.rows.map((row) => (
              <p key={row.label} className={styles.tipRow}>
                <span>{row.label}</span>
                <b>{row.value}</b>
              </p>
            ))}
          </div>
        )}
      </div>

      <p className={styles.legend}>{shown === null ? text.legendGrouped : text.legendSingle}</p>
      <p id={hintId} className="sr-only">
        {hint}
      </p>
      <p aria-live="polite" className="sr-only">
        {announced}
      </p>
    </div>
  );
}
