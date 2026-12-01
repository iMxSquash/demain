"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";

import { formatAxisAmount } from "./axis-format";
import { fullWindow } from "./month-window";
import { useMonthReading, useMonthView, ZoomRow, type ZoomText } from "./month-zoom";
import styles from "./simulation-chart.module.css";
import { textWidth, useFontsReady } from "./text-measure";
import {
  BLUR_FADE,
  buildSimulationGeometry,
  placeEndLabels,
  restMarkerMonths,
  simulationMonthAt,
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
import { useElementWidth } from "./use-element-width";

export interface SimulationChartText extends SimulationKindText, ZoomText {
  upToToday: string;
  /** Zone label after today. */
  simulatedZone: string;
  /** The tag on the blur. */
  estimate: string;
  legend: string;
}

export interface SimulationChartProps extends SimulationData {
  /** Name of the chart ("Checking"): the plot's name adds the months shown. */
  label: string;
  /** How to read and zoom the chart with the keyboard, read by assistive technology. */
  hint: string;
  currency: string;
  locale: string;
  text: SimulationChartText;
}

const TOP = 28;
const PLOT_HEIGHT = 280;
const BOTTOM = 36;
const HEIGHT = TOP + PLOT_HEIGHT + BOTTOM;
const LEFT = 52;
// The names at the end live in the right margin, narrower on a small chart.
const RIGHT = { wide: 120, narrow: 108, below: 560 };
const FALLBACK_WIDTH = 640;
const MIN_LABEL_GAP = 52;
const AXIS_LABEL_OFFSET = 8;
const ZONE_LABEL = { gap: 6, lift: 10 };
const X_LABEL_BASELINE = 22;
const PILL = { top: 8, height: 20, padding: 16 };
const ESTIMATE_INSET = 8;
const MARKER = { rest: 4.5, reading: 5.5 };
// Marker centre and name start, from the right edge of the plot.
const END_NAME = { marker: 14, text: 23, room: 24 };
const TIP = { gap: 12 };

/** Round markers only (owner): filled disc, ring, half-filled disc, ring with a dot. */
function Marker({ position, x, y, r }: { position: number; x: number; y: number; r: number }) {
  if (position === 0) return <circle cx={x} cy={y} r={r} className={styles.markerFill} />;
  const inner = r - 0.75;
  return (
    <g>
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

// React ids are not valid in every `url(#...)` reference.
function svgId(id: string, suffix: string): string {
  return `${id.replace(/[^\w-]/g, "")}-${suffix}`;
}

/**
 * Diagram 1 of the comparison (DESIGN.md section 20): the month ends of one kind of account for 1
 * to 4 simulations, after the real months shared by all and drawn once. Simulations are told apart
 * by their position (line style, round marker, name at the end), never by colour. The month axis
 * zooms and pans; the data table keeps every month.
 */
export function SimulationChart({
  label,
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

  const reactId = useId();
  const hintId = `${reactId}-hint`;
  const clipId = svgId(reactId, "clip");
  const joinId = svgId(reactId, "join");
  const plotRef = useRef<HTMLDivElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const estimateRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const pillTextRef = useRef<SVGTextElement>(null);
  const upToTodayRef = useRef<SVGTextElement>(null);
  const simulatedRef = useRef<SVGTextElement>(null);
  const measureRef = useRef<SVGTextElement>(null);
  const width = useElementWidth(plotRef, FALLBACK_WIDTH);
  const fontsReady = useFontsReady();

  const monthView = useMonthView(count);
  const { view, setView, cursor } = monthView;
  const [pillWidth, setPillWidth] = useState(0);
  const [upToTodayWidth, setUpToTodayWidth] = useState(0);
  const [simulatedWidth, setSimulatedWidth] = useState(0);
  const [endNames, setEndNames] = useState<string[]>(() => simulations.map((s) => s.label));

  const right = width < RIGHT.below ? RIGHT.narrow : RIGHT.wide;
  const geometry = buildSimulationGeometry({
    width,
    height: HEIGHT,
    margin: { top: TOP, right, bottom: BOTTOM, left: LEFT },
    todayIndex,
    real: real.values,
    simulations: simulations.map((entry) => entry.values),
    window: view,
    minLabelGap: MIN_LABEL_GAP,
    todayLabelHalfWidth: pillWidth / 2,
  });
  const { plot, xs, todayX, blur } = geometry;
  const todayShown = todayIndex >= view.first && todayIndex <= view.last;
  const fadeMiddle = todayX - BLUR_FADE / 2;
  const range = {
    from: months[view.first]?.label ?? "",
    to: months[view.last]?.label ?? "",
  };

  // Words change with the language: the Today pill fits its word, a zone label that does not
  // fit its zone is left out, and a name longer than the right margin ends with an ellipsis.
  const nameKey = simulations.map((entry) => entry.label).join("\n");
  useLayoutEffect(() => {
    // The zone labels and the pill exist only while today is shown: keep their last width.
    if (pillTextRef.current !== null) setPillWidth(textWidth(pillTextRef.current) + PILL.padding);
    if (upToTodayRef.current !== null) setUpToTodayWidth(textWidth(upToTodayRef.current));
    if (simulatedRef.current !== null) setSimulatedWidth(textWidth(simulatedRef.current));
    const measure = measureRef.current;
    if (measure === null) return;
    const room = right - END_NAME.room;
    setEndNames(
      nameKey.split("\n").map((name) => {
        measure.textContent = name;
        if (measure.getComputedTextLength() <= room) return name;
        let cut = name;
        while (cut.length > 1 && measure.getComputedTextLength() > room) {
          cut = cut.slice(0, -1);
          measure.textContent = `${cut.trimEnd()}…`;
        }
        return measure.textContent;
      }),
    );
  }, [text.today, text.upToToday, text.simulatedZone, nameKey, right, fontsReady, todayShown]);

  // The blur and the tooltip are HTML over the plot, placed from the geometry after render:
  // the content security policy forbids style attributes, so the position goes through the CSSOM.
  useLayoutEffect(() => {
    const zone = zoneRef.current;
    const estimate = estimateRef.current;
    if (zone === null || estimate === null) return;
    zone.hidden = blur === null;
    if (blur === null) return;
    zone.style.left = `${blur.from}px`;
    zone.style.top = `${plot.top}px`;
    zone.style.width = `${blur.to - blur.from}px`;
    zone.style.height = `${plot.bottom - plot.top}px`;
    zone.dataset.faded = String(blur.faded);
    estimate.style.left = `${Math.max(todayX, plot.left) + ESTIMATE_INSET - blur.from}px`;
  }, [blur, plot, todayX]);

  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (tip === null || cursor === null) return;
    const x = xs[cursor] ?? plot.left;
    const after = x + TIP.gap;
    const left = after + tip.offsetWidth > width ? x - TIP.gap - tip.offsetWidth : after;
    tip.style.left = `${Math.max(0, left)}px`;
    tip.style.top = `${plot.top + ESTIMATE_INSET}px`;
  }, [cursor, xs, plot, width]);

  // Focus starts on today, or on the first month shown when today is out of view.
  const { zoomed, announced, panning, zoom, plotHandlers } = useMonthReading({
    ...monthView,
    count,
    plotRef,
    step: geometry.step,
    monthAt: (x) => simulationMonthAt(geometry, view, x),
    startMonth: () => cursor ?? (todayShown ? todayIndex : view.first),
    announcement: (index) => readSimulationMonth(data, index, text).announcement,
  });

  // A month moved out of view by a pan is not read over the axis or the margin.
  const cursorShown = cursor !== null && cursor >= view.first && cursor <= view.last;
  const reading = cursorShown ? readSimulationMonth(data, cursor, text) : null;
  const cursorX = cursor === null ? 0 : (xs[cursor] ?? plot.left);
  const readingOnBlur = cursorX >= fadeMiddle;
  const zoneSplit = Math.min(Math.max(todayX + 1, plot.left), plot.right);
  const endYs =
    view.last > todayIndex
      ? placeEndLabels(
          geometry.lines.map((line) => line.points[view.last]?.y ?? plot.top),
          plot.bottom,
        )
      : [];
  const showUpToToday = todayShown && upToTodayWidth + ZONE_LABEL.gap <= todayX - plot.left;
  const showSimulated =
    todayShown && todayIndex < view.last && simulatedWidth + ZONE_LABEL.gap <= plot.right - todayX;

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
        aria-label={`${label}, ${fillTemplate(text.range, range)}`}
        aria-describedby={hintId}
        tabIndex={0}
        className={styles.plot}
        data-zoomed={zoomed ? "" : undefined}
        {...plotHandlers}
      >
        {/* Every simulation is an estimate: the blur after today, clipped to the plot. */}
        <div ref={zoneRef} aria-hidden="true" className={`holo ${styles.zone ?? ""}`}>
          <span ref={estimateRef} className={styles.estimate}>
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
            <clipPath id={clipId}>
              <rect
                x={plot.left}
                y={0}
                width={Math.max(0, plot.right - plot.left)}
                height={plot.bottom + 4}
              />
            </clipPath>
            {/* The real line turns to ink in the middle of the fade, before the lobes, so it
                never runs white on the cream of the blur in the dark theme. */}
            <linearGradient
              id={joinId}
              gradientUnits="userSpaceOnUse"
              x1={todayX - BLUR_FADE}
              x2={todayX}
              y1={0}
              y2={0}
            >
              <stop offset={0.35} className={styles.stopReal} />
              <stop offset={0.45} className={styles.stopInk} />
            </linearGradient>
          </defs>

          {geometry.yTicks.map((tick) => (
            <g key={tick.value}>
              {zoneSplit > plot.left ? (
                <line
                  x1={plot.left}
                  x2={zoneSplit}
                  y1={tick.y}
                  y2={tick.y}
                  className={tick.value === 0 ? styles.zero : styles.grid}
                />
              ) : null}
              {zoneSplit < plot.right ? (
                <line
                  x1={zoneSplit}
                  x2={plot.right}
                  y1={tick.y}
                  y2={tick.y}
                  className={tick.value === 0 ? styles.zeroInk : styles.gridInk}
                />
              ) : null}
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

          <g clipPath={`url(#${clipId})`}>
            <path
              d={geometry.realPath}
              data-real=""
              stroke={`url(#${joinId})`}
              className={styles.real}
            />
            {geometry.lines.map((line, position) => {
              const style = SIMULATION_LINE_STYLES[position] ?? "solid";
              return (
                <path
                  key={simulations[position]?.id}
                  d={line.path}
                  data-simulation={style}
                  strokeDasharray={SIMULATION_DASHES[style]}
                  className={styles.simulated}
                />
              );
            })}
          </g>

          <g className={styles.onBlur}>
            {geometry.lines.map((line, position) =>
              restMarkerMonths(todayIndex, lastIndex, position, view).map((month) => {
                const point = line.points[month];
                return point === undefined ? null : (
                  <Marker
                    key={`${position}-${month}`}
                    position={position}
                    x={point.x}
                    y={point.y}
                    r={MARKER.rest}
                  />
                );
              }),
            )}
          </g>

          {/* Names at the end of the months shown, on the card, so simulations never rest on
              the line style alone. */}
          <g className={`${styles.onCard ?? ""} ${styles.endName ?? ""}`}>
            {endYs.map((y, position) => (
              <g key={simulations[position]?.id}>
                <Marker
                  position={position}
                  x={plot.right + END_NAME.marker}
                  y={y}
                  r={MARKER.rest}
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
              <text
                ref={upToTodayRef}
                x={todayX - ZONE_LABEL.gap}
                y={plot.top - ZONE_LABEL.lift}
                textAnchor="end"
                visibility={showUpToToday ? "visible" : "hidden"}
              >
                {text.upToToday}
              </text>
              <text
                ref={simulatedRef}
                x={todayX + ZONE_LABEL.gap}
                y={plot.top - ZONE_LABEL.lift}
                visibility={showSimulated ? "visible" : "hidden"}
              >
                {text.simulatedZone}
              </text>
              <line
                className={styles.today}
                x1={todayX}
                x2={todayX}
                y1={plot.top}
                y2={plot.bottom}
              />
              <rect
                className={styles.todayPill}
                x={todayX - pillWidth / 2}
                y={plot.bottom + PILL.top}
                width={pillWidth}
                height={PILL.height}
                rx={PILL.height / 2}
              />
              <text
                ref={pillTextRef}
                className={styles.todayText}
                x={todayX}
                y={plot.bottom + X_LABEL_BASELINE}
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
            <g className={readingOnBlur ? styles.onBlur : styles.onCard}>
              <line
                className={styles.crosshair}
                x1={cursorX}
                x2={cursorX}
                y1={plot.top}
                y2={plot.bottom}
              />
              <g className={readingOnBlur ? undefined : styles.readReal}>
                {(isSharedMonth(data, cursor) ? geometry.lines.slice(0, 1) : geometry.lines).map(
                  (line, position) => {
                    const point = line.points[cursor];
                    return point === undefined ? null : (
                      <Marker
                        key={position}
                        position={position}
                        x={point.x}
                        y={point.y}
                        r={MARKER.reading}
                      />
                    );
                  },
                )}
              </g>
            </g>
          )}
        </svg>

        {reading === null ? null : (
          <div ref={tipRef} className={styles.tip}>
            <p className={styles.tipHead}>
              {reading.month} <span>{reading.kind}</span>
            </p>
            {reading.rows.map((row, position) => (
              <p key={position} className={styles.tipRow}>
                <span>{row.label}</span>
                <b>{row.value}</b>
              </p>
            ))}
          </div>
        )}
      </div>

      <p className={styles.legend}>{text.legend}</p>
      <p id={hintId} className="sr-only">
        {hint}
      </p>
      <p aria-live="polite" className="sr-only">
        {announced}
      </p>
    </div>
  );
}
