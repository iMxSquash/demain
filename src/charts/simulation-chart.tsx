"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";

import { useAmountsHidden } from "../components/amount";
import { formatAxisAmount } from "./axis-format";
import { Marker, MARKER_RADIUS, seriesClass } from "./line-sample";
import {
  AXIS_LABEL_OFFSET,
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
  X_LABEL_BASELINE,
  ZoomRow,
  type ZoomText,
} from "./month-zoom";
import styles from "./simulation-chart.module.css";
import { ellipsize, textWidth, useFontsReady } from "./text-measure";
import { ReadingStatus } from "./text-parts";
import {
  buildSimulationGeometry,
  endOfLine,
  placeEndLabels,
  restMarkerMonths,
  simulationMonthAt,
  type TrajectoryGeometry,
} from "./trajectory-geometry";
import {
  assertSimulationData,
  fillTemplate,
  isSharedMonth,
  readSimulationMonth,
  SIMULATION_DASHES,
  SIMULATION_LINE_STYLES,
  type SimulationData,
  type SimulationKindText,
} from "./trajectory-types";
import { FALLBACK_WIDTH, useElementWidth } from "./use-element-width";

export interface SimulationChartText extends SimulationKindText, ZoomText {
  /** Says, at the end of the name of the plot, that the months after today are estimates. */
  estimateNote?: string;
  legend: string;
}

export interface SimulationChartProps extends SimulationData {
  /** Name of the chart ("Checking"): the plot's name adds the months shown. */
  label: string;
  /** The kind of account, whose colour the real months take. */
  account?: "checking" | "savings";
  /** How to read and zoom the chart with the keyboard, read by assistive technology. */
  hint: string;
  currency: string;
  locale: string;
  text: SimulationChartText;
}

const PILL = { initialWidth: 76, padding: 20, y: 2, height: 22, textY: 17 };
// Marker centre and name start, from the right edge of the plot, and the room the name leaves.
const END_NAME = { marker: 15, text: 26, room: 28 };

/** The zone after today, square on the Today rule and rounded on the edge of the plot. */
function bandPath(from: number, { right, top, bottom }: TrajectoryGeometry["plot"]): string {
  const r = Math.min(BAND_RADIUS, right - from);
  return `M${from},${top}H${right - r}q${r},0 ${r},${r}V${bottom - r}q0,${r} ${-r},${r}H${from}Z`;
}

/**
 * Diagram 1 of the comparison (DESIGN.md sections 20 and 29): the month ends of one kind of account
 * for 1 to 4 simulations, after the real months shared by all and drawn once. A simulation is told
 * apart by its position (line style, round marker, name at the end); its colour only helps. The
 * month axis zooms and pans; the data table keeps every month.
 */
export function SimulationChart({
  label,
  account = "checking",
  hint,
  currency,
  locale,
  text,
  ...data
}: SimulationChartProps) {
  assertSimulationData(data);
  const { months, todayIndex, real, simulations } = data;
  const count = months.length;
  const lastIndex = count - 1;

  const isHidden = useAmountsHidden();
  const reactId = useId();
  const hintId = `${reactId}-hint`;
  const clipId = svgId(reactId, "clip");
  const plotRef = useRef<HTMLDivElement>(null);
  const pillTextRef = useRef<SVGTextElement>(null);
  const measureRef = useRef<SVGTextElement>(null);
  const width = useElementWidth(plotRef, FALLBACK_WIDTH);
  const fontsReady = useFontsReady();

  const monthView = useMonthView(count);
  const { view, drawn, cursor } = monthView;
  const [pillWidth, setPillWidth] = useState(PILL.initialWidth);
  const [endNames, setEndNames] = useState<string[]>(() => simulations.map((s) => s.label));

  const right = rightMargin(width);
  const geometry = buildSimulationGeometry({
    width,
    height: HEIGHT,
    margin: { top: TOP, right, bottom: BOTTOM, left: LEFT },
    todayIndex,
    real: real.values,
    simulations: simulations.map((entry) => entry.values),
    window: drawn,
    minLabelGap: MIN_LABEL_GAP,
    todayLabelHalfWidth: 0,
    labelToday: true,
    fitsEveryMonth: true,
  });
  const { plot, xs, todayX } = geometry;
  const todayShown = todayIndex >= drawn.first && todayIndex <= drawn.last;
  const bandFrom = Math.max(todayX, plot.left);
  const pillX = Math.max(plot.left, Math.min(todayX - pillWidth / 2, plot.right - pillWidth));
  const range = {
    from: months[view.first]?.label ?? "",
    to: months[view.last]?.label ?? "",
  };

  // Words change with the language: the Today pill fits its word, and a name longer than the right
  // margin ends with an ellipsis. In a hidden diagram no word has a width: measured once it is shown.
  const isDrawn = width > 0;
  const nameKey = simulations.map((entry) => entry.label).join("\n");
  useLayoutEffect(() => {
    // The pill exists only while today is shown, and has no width while the chart is hidden.
    const measured = textWidth(pillTextRef.current);
    if (measured > 0) setPillWidth(measured + PILL.padding);
    const measure = measureRef.current;
    if (measure === null || !isDrawn) return;
    const room = right - END_NAME.room;
    setEndNames(nameKey.split("\n").map((name) => ellipsize(measure, name, room)));
  }, [text.today, nameKey, right, fontsReady, todayShown, isDrawn]);

  // Focus starts on today, or on the first month shown when today is out of view.
  const { zoomed, announced, panning, zoom, showAll, plotHandlers } = useMonthReading({
    ...monthView,
    count,
    plotRef,
    step: geometry.step,
    monthAt: (x) => simulationMonthAt(geometry, drawn, x),
    startMonth: () =>
      cursor ?? (todayIndex >= view.first && todayIndex <= view.last ? todayIndex : view.first),
    announcement: (index) => readSimulationMonth(data, index, text).announcement,
  });

  // A month moved out of view by a pan is not read over the axis or the margin.
  const cursorShown = cursor !== null && cursor >= drawn.first && cursor <= drawn.last;
  const isShared = cursorShown && isSharedMonth(data, cursor);
  const cursorX = cursor === null ? 0 : (xs[cursor] ?? plot.left);
  const endYs =
    drawn.last > todayIndex
      ? placeEndLabels(
          geometry.lines.map((line) => endOfLine(line.points, drawn)),
          plot.bottom,
        )
      : [];
  const accountClass = styles[account] ?? "";
  const plotLabel = `${label}, ${fillTemplate(text.range, range)}`;

  return (
    <div data-chart="" className={styles.root}>
      <ZoomRow
        label={label}
        view={view}
        count={count}
        range={range}
        panning={panning}
        text={text}
        onZoom={zoom}
        onShowAll={showAll}
      />

      <div
        ref={plotRef}
        role="group"
        aria-label={text.estimateNote ? `${plotLabel}. ${text.estimateNote}` : plotLabel}
        aria-describedby={hintId}
        tabIndex={0}
        className={styles.plot}
        data-zoomed={zoomed ? "" : undefined}
        {...plotHandlers}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          width={width}
          height={HEIGHT}
          className={styles.svg}
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={plot.left}
                y={0}
                width={Math.max(0, plot.right - plot.left)}
                height={plot.bottom + 4}
              />
            </clipPath>
          </defs>

          {bandFrom < plot.right ? (
            <path
              d={bandPath(bandFrom, plot)}
              data-estimate-band=""
              className={styles.estimateBand}
            />
          ) : null}

          {geometry.yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={plot.left}
                x2={plot.right}
                y1={tick.y}
                y2={tick.y}
                className={tick.value === 0 ? styles.zero : styles.grid}
              />
              {/* An axis is made of amounts too: `Amount` is HTML, which an SVG cannot hold. */}
              <text
                data-amount=""
                className={isHidden ? "amount-hidden" : undefined}
                x={plot.left - AXIS_LABEL_OFFSET}
                y={tick.y}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {formatAxisAmount(tick.value, currency, locale)}
              </text>
            </g>
          ))}

          {todayShown ? (
            <line
              data-today=""
              className={styles.today}
              x1={todayX}
              x2={todayX}
              y1={PILL.y + PILL.height}
              y2={plot.bottom}
            />
          ) : null}

          <g clipPath={`url(#${clipId})`}>
            <path
              d={geometry.realPath}
              data-real=""
              className={`${styles.curve ?? ""} ${accountClass}`}
            />
            {geometry.lines.map((line, position) => {
              const style = SIMULATION_LINE_STYLES[position] ?? "solid";
              return (
                <path
                  key={simulations[position]?.id}
                  d={line.path}
                  data-simulation={style}
                  strokeDasharray={SIMULATION_DASHES[style]}
                  className={`${styles.curve ?? ""} ${seriesClass(position)}`}
                />
              );
            })}
          </g>

          <g className={`${styles.onBand ?? ""} ${styles.series1 ?? ""}`}>
            {geometry.lines.map((line, position) =>
              restMarkerMonths(todayIndex, lastIndex, position, drawn).map((month) => {
                const point = line.points[month];
                return point === undefined ? null : (
                  <Marker
                    key={`${position}-${month}`}
                    position={position}
                    x={point.x}
                    y={point.y}
                    r={MARKER_RADIUS.rest}
                  />
                );
              }),
            )}
          </g>

          {/* Names at the end of the months shown, on the card, so simulations never rest on
              the line style alone. */}
          <g className={`${styles.endName ?? ""} ${styles.series1 ?? ""}`}>
            {endYs.map((y, position) => (
              <g key={simulations[position]?.id}>
                <Marker
                  position={position}
                  x={plot.right + END_NAME.marker}
                  y={y}
                  r={MARKER_RADIUS.rest}
                />
                <text x={plot.right + END_NAME.text} y={y} dominantBaseline="middle">
                  {endNames[position] ?? simulations[position]?.label}
                  {endNames[position] !== simulations[position]?.label ? (
                    <title>{simulations[position]?.label}</title>
                  ) : null}
                </text>
              </g>
            ))}
          </g>
          <text ref={measureRef} className={styles.measure} x={0} y={0} />

          {todayShown ? (
            <>
              <rect
                className={styles.todayPill}
                x={pillX}
                y={PILL.y}
                width={pillWidth}
                height={PILL.height}
                rx={PILL.height / 2}
              />
              <text
                ref={pillTextRef}
                className={styles.todayText}
                x={pillX + pillWidth / 2}
                y={PILL.textY}
                textAnchor="middle"
              >
                {text.today}
              </text>
            </>
          ) : null}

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

          {cursor === null || !cursorShown ? null : (
            <g className={cursor >= todayIndex ? styles.onBand : undefined}>
              <line
                className={styles.crosshair}
                x1={cursorX}
                x2={cursorX}
                y1={plot.top}
                y2={plot.bottom}
              />
              {/* A month every simulation shares has one marker, in the colour of the real months. */}
              <g className={isShared ? accountClass : styles.series1}>
                {(isShared ? geometry.lines.slice(0, 1) : geometry.lines).map((line, position) => {
                  const point = line.points[cursor];
                  return point === undefined ? null : (
                    <Marker
                      key={position}
                      position={position}
                      x={point.x}
                      y={point.y}
                      r={MARKER_RADIUS.reading}
                    />
                  );
                })}
              </g>
            </g>
          )}
        </svg>

        <ReadingTip
          reading={cursorShown ? readSimulationMonth(data, cursor, text) : null}
          positions={isShared ? [] : simulations.map((_, position) => position)}
          from={cursorX}
          to={cursorX}
          width={width}
        />
      </div>

      <p className={styles.legend}>{text.legend}</p>
      <ReadingStatus hintId={hintId} hint={hint} announced={announced} />
    </div>
  );
}
