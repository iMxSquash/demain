"use client";

import { useId, useRef } from "react";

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
import { AmountAxis, ComparisonFrame, MonthAxis } from "./comparison-frame";
import { seriesClass } from "./line-sample";
import {
  BAND_RADIUS,
  BOTTOM,
  HEIGHT,
  LEFT,
  MIN_LABEL_GAP,
  ReadingTip,
  rightMargin,
  svgId,
  TOP,
  useMonthReading,
  useMonthView,
  type ZoomText,
} from "./month-zoom";
import styles from "./simulation-chart.module.css";
import { useFittedNames } from "./text-measure";
import { FALLBACK_WIDTH, useElementWidth } from "./use-element-width";

export interface BarChartText extends ZoomText, BarReadingText {
  /** Says, at the end of the name of the plot, that every month shown is an estimate. */
  estimateNote?: string;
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

// "Income" sits under the top of the plot, "Expenses" above its bottom.
const DIRECT_LABEL = { x: 8, income: 18, expenses: 10 };
// Names in the right margin: from 14 px under the top, 20 px apart, each after its swatch.
const NAMES = { top: 14, gap: 20, x: 10, swatch: { width: 10, height: 12 }, text: 26, room: 8 };
const MONTH_READ_RADIUS = 4;

/** How a bar or a swatch is painted: filled, with a pattern, or its outline alone. */
function paint(
  pattern: BarPattern,
  position: number,
  patternId: (pattern: BarPattern, position: number) => string,
) {
  const series = seriesClass(position);
  if (pattern === "solid") return { fill: "currentColor", className: series };
  const outlined = `${styles.barOutline ?? ""} ${series}`;
  if (pattern === "hollow") return { className: `${outlined} ${styles.barHollow ?? ""}` };
  return { fill: `url(#${patternId(pattern, position)})`, className: outlined };
}

/**
 * Diagram 2 of the comparison (DESIGN.md sections 20 and 29): income above zero and expenses below,
 * per month, on the band of the estimates, since every month shown is simulated. By default every
 * simulation is drawn, its bars grouped by month and told apart by the pattern of its position and
 * its name on the right; with `shownId`, one simulation alone, its expenses hatched and the constant
 * pace of each month as ticks. The month axis zooms and pans as diagram 1; the data table keeps
 * every month.
 */
export function BarChart({ label, hint, currency, locale, text, shownId, ...data }: BarChartProps) {
  assertBarData(data);
  const shown = shownPosition(data, shownId);
  const { months, simulations } = data;
  const count = months.length;

  const reactId = useId();
  const clipId = svgId(reactId, "clip");
  const patternId = (pattern: BarPattern, position: number) =>
    svgId(reactId, `${pattern}-${position}`);
  const plotRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(plotRef, FALLBACK_WIDTH);

  const monthView = useMonthView(count);
  const { view, drawn, cursor } = monthView;
  const named = shown === null ? simulations : simulations.slice(shown, shown + 1);

  const right = rightMargin(width);
  const geometry = buildBarGeometry({
    width,
    height: HEIGHT,
    margin: { top: TOP, right, bottom: BOTTOM, left: LEFT },
    series: simulations,
    shown,
    window: drawn,
    minLabelGap: MIN_LABEL_GAP,
  });
  const { plot, xs, slot } = geometry;
  const nameRoom = right - (shown === null ? NAMES.text : NAMES.x) - NAMES.room;

  const { names, measureRef } = useFittedNames(
    named.map((entry) => entry.label),
    nameRoom,
    width > 0,
  );

  const monthReading = useMonthReading({
    ...monthView,
    count,
    plotRef,
    step: slot,
    monthAt: (x) => barMonthAt(geometry, drawn, x),
    // Every month is simulated: focus starts on the first month shown.
    startMonth: () => cursor ?? view.first,
    announcement: (index) => readBarMonth(data, index, shown, text).announcement,
  });

  const cursorShown = cursor !== null && cursor >= drawn.first && cursor <= drawn.last;
  const cursorX = cursor === null ? 0 : (xs[cursor] ?? plot.left);
  const reading = cursorShown ? readBarMonth(data, cursor, shown, text) : null;
  const shownName = shown === null ? undefined : simulations[shown]?.label;
  // The order of the rows of `readBarMonth`.
  const readPositions =
    shown === null ? simulations.map((_, position) => position) : [...new Set([shown, 0])];

  return (
    <ComparisonFrame
      label={label}
      plotName={shownName === undefined ? label : `${label}, ${shownName}`}
      months={months}
      reading={monthReading}
      width={width}
      hint={hint}
      text={text}
      legend={shown === null ? text.legendGrouped : text.legendSingle}
      tip={
        <ReadingTip
          reading={reading}
          positions={readPositions}
          from={cursorX - slot / 2}
          to={cursorX + slot / 2}
          width={width}
        />
      }
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            x={plot.left}
            y={plot.top}
            width={plot.right - plot.left}
            height={plot.bottom - plot.top}
          />
        </clipPath>
        {/* 45 degrees: the expenses of the simulation shown. */}
        {shown === null ? null : (
          <pattern
            id={patternId("hatched", shown)}
            width={4}
            height={4}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
            className={seriesClass(shown)}
          >
            <rect width={2} height={4} fill="currentColor" />
          </pattern>
        )}
        <pattern
          id={patternId("striped", 1)}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          className={seriesClass(1)}
        >
          <rect width={4} height={2} fill="currentColor" />
        </pattern>
        <pattern
          id={patternId("dotted", 2)}
          width={4}
          height={4}
          patternUnits="userSpaceOnUse"
          className={seriesClass(2)}
        >
          <circle cx={2} cy={2} r={1} fill="currentColor" />
        </pattern>
      </defs>

      {/* Every month shown is simulated: the band fills the plot. */}
      <rect
        data-estimate-band=""
        className={styles.estimateBand}
        x={plot.left}
        y={plot.top}
        width={plot.right - plot.left}
        height={plot.bottom - plot.top}
        rx={BAND_RADIUS}
      />

      <AmountAxis plot={plot} ticks={geometry.yTicks} currency={currency} locale={locale} />

      <g clipPath={`url(#${clipId})`}>
        {cursorShown ? (
          <rect
            className={styles.monthRead}
            x={cursorX - slot / 2}
            y={plot.top}
            width={slot}
            height={plot.bottom - plot.top}
            rx={MONTH_READ_RADIUS}
          />
        ) : null}
        {geometry.bars.map((bar) => (
          <path
            key={`${bar.position}-${bar.month}-${bar.flow}`}
            d={bar.path}
            data-bar={bar.flow}
            data-pattern={bar.pattern}
            {...paint(bar.pattern, bar.position, patternId)}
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

      {/* The simulations named in the right margin, each after a swatch of its bars when they
              are grouped, so a pattern is never read alone. */}
      <g className={styles.endName}>
        {named.map((entry, rank) => {
          const y = plot.top + NAMES.top + rank * NAMES.gap;
          const textX = plot.right + (shown === null ? NAMES.text : NAMES.x);
          return (
            <g key={entry.id}>
              {shown === null ? (
                <rect
                  x={plot.right + NAMES.x}
                  y={y - NAMES.swatch.height / 2}
                  width={NAMES.swatch.width}
                  height={NAMES.swatch.height}
                  rx={1}
                  {...paint(BAR_PATTERNS[rank] ?? "solid", rank, patternId)}
                />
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

      <MonthAxis plot={plot} ticks={geometry.xTicks} months={months} />
    </ComparisonFrame>
  );
}
