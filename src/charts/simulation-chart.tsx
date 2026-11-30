"use client";

import { Minus, Plus } from "@phosphor-icons/react/ssr";
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import { Icon } from "../components/icon";
import { formatAxisAmount } from "./axis-format";
import { moveCursor } from "./cursor";
import {
  canZoomIn,
  fullWindow,
  isZoomed,
  panWindow,
  showMonth,
  zoomWindow,
  type MonthWindow,
  type ZoomDirection,
} from "./month-window";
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

export interface SimulationChartText extends SimulationKindText {
  upToToday: string;
  /** Zone label after today. */
  simulatedZone: string;
  /** The tag on the blur. */
  estimate: string;
  zoomIn: string;
  zoomOut: string;
  showAll: string;
  /** Name of the zoom controls, with `{chart}`. */
  zoomGroup: string;
  /** The months shown, with `{from}` and `{to}`. */
  range: string;
  /** The months shown once zoomed, with `{from}` and `{to}`. */
  showing: string;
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
const PAN_STEP = 3;
// Pixels of a pinch (ctrl and wheel) for one zoom step.
const WHEEL_ZOOM_STEP = 40;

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

  const [view, setView] = useState<MonthWindow>(() => fullWindow(count));
  const [cursor, setCursor] = useState<number | null>(null);
  const [announced, setAnnounced] = useState("");
  const [pillWidth, setPillWidth] = useState(0);
  const [upToTodayWidth, setUpToTodayWidth] = useState(0);
  const [simulatedWidth, setSimulatedWidth] = useState(0);
  const [endNames, setEndNames] = useState<string[]>(() => simulations.map((s) => s.label));
  const drag = useRef<{ x: number; view: MonthWindow; moved: boolean } | null>(null);
  // The months shown are not announced at every month a drag crosses.
  const [panning, setPanning] = useState(false);

  // A new range (another horizon) starts again on every month.
  const [shownCount, setShownCount] = useState(count);
  if (shownCount !== count) {
    setShownCount(count);
    setView(fullWindow(count));
    setCursor(null);
  }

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
  const zoomed = isZoomed(view, count);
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

  // A trackpad pinch (ctrl and wheel) zooms around the pointer; a sideways scroll pans a zoomed
  // view; a plain vertical scroll stays the page's. React wheel listeners are passive, so a
  // native one is needed to prevent the browser zoom.
  // A gesture sends many small events: they add up to a zoom step or to the width of a month
  // before the view moves, so a pinch does not jump from one end to the other.
  const wheel = useRef({ zoom: 0, pan: 0 });
  const handleWheel = useEffectEvent((event: WheelEvent, left: number) => {
    if (event.ctrlKey) {
      event.preventDefault();
      wheel.current.zoom += event.deltaY;
      if (Math.abs(wheel.current.zoom) < WHEEL_ZOOM_STEP) return;
      const centre = simulationMonthAt(geometry, view, event.clientX - left);
      setView(zoomWindow(view, count, wheel.current.zoom > 0 ? "out" : "in", centre));
      wheel.current.zoom = 0;
      return;
    }
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && zoomed) {
      event.preventDefault();
      wheel.current.pan += event.deltaX;
      const months = geometry.step > 0 ? Math.trunc(wheel.current.pan / geometry.step) : 0;
      if (months === 0) return;
      setView(panWindow(view, count, months));
      wheel.current.pan -= months * geometry.step;
    }
  });
  useEffect(() => {
    const element = plotRef.current;
    if (element === null) return;
    const listener = (event: WheelEvent) =>
      handleWheel(event, element.getBoundingClientRect().left);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, []);

  function read(index: number, announce: boolean) {
    setCursor(index);
    setView((shown) => showMonth(shown, index));
    if (announce) setAnnounced(readSimulationMonth(data, index, text).announcement);
  }

  function zoom(direction: ZoomDirection) {
    setView((shown) => zoomWindow(shown, count, direction, cursor ?? undefined));
  }

  // Focus starts on today, or on the first month shown when today is out of view.
  function startMonth(): number {
    return cursor ?? (todayShown ? todayIndex : view.first);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key } = event;
    if (event.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) {
      event.preventDefault();
      setView(panWindow(view, count, key === "ArrowRight" ? PAN_STEP : -PAN_STEP));
      return;
    }
    if (key === "+" || key === "=") {
      event.preventDefault();
      zoom("in");
      return;
    }
    if (key === "-" || key === "_") {
      event.preventDefault();
      zoom("out");
      return;
    }
    if (key === "0") {
      event.preventDefault();
      setView(fullWindow(count));
      return;
    }
    if (key === "Escape") {
      setCursor(null);
      return;
    }
    const next = moveCursor(key, startMonth(), lastIndex);
    if (next === null) return;
    // The arrows would otherwise scroll the page.
    event.preventDefault();
    read(next, true);
  }

  function pointerMonth(event: PointerEvent<HTMLDivElement>): number {
    return simulationMonthAt(
      geometry,
      view,
      event.clientX - event.currentTarget.getBoundingClientRect().left,
    );
  }

  // Dragging pans a zoomed view; a press without a move reads the month.
  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    // A press released outside the plot never sent its pointerup.
    if (current !== null && event.buttons === 0) drag.current = null;
    if (drag.current === null || current === null) {
      read(pointerMonth(event), false);
      return;
    }
    if (!zoomed || geometry.step === 0) return;
    const months = Math.round((current.x - event.clientX) / geometry.step);
    if (months === 0 && !current.moved) return;
    if (!current.moved) {
      current.moved = true;
      setPanning(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setView(panWindow(current.view, count, months));
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    drag.current = null;
    setPanning(false);
    if (current !== null && !current.moved) read(pointerMonth(event), true);
  }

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

  function zoomButton(direction: ZoomDirection, enabled: boolean) {
    return (
      <button
        type="button"
        className={styles.iconButton}
        aria-label={direction === "in" ? text.zoomIn : text.zoomOut}
        // Not `disabled`: the focus would fall to the page when the last step makes it useless.
        aria-disabled={enabled ? undefined : true}
        onClick={() => {
          if (enabled) zoom(direction);
        }}
      >
        <Icon icon={direction === "in" ? Plus : Minus} />
      </button>
    );
  }

  return (
    <div className={styles.root}>
      <div
        role="group"
        aria-label={fillTemplate(text.zoomGroup, { chart: label })}
        className={styles.zoom}
      >
        {zoomButton("out", zoomed)}
        {zoomButton("in", canZoomIn(view))}
        <button
          type="button"
          className={styles.showAll}
          aria-disabled={zoomed ? undefined : true}
          onClick={() => {
            if (zoomed) setView(fullWindow(count));
          }}
        >
          {text.showAll}
        </button>
        <span aria-live={panning ? "off" : "polite"} className={styles.status}>
          {fillTemplate(zoomed ? text.showing : text.range, range)}
        </span>
      </div>

      <div
        ref={plotRef}
        role="group"
        aria-label={`${label}, ${fillTemplate(text.range, range)}`}
        aria-describedby={hintId}
        tabIndex={0}
        className={styles.plot}
        data-zoomed={zoomed ? "" : undefined}
        onKeyDown={handleKeyDown}
        // A click focuses the plot before it reads its month: only the keyboard starts on today.
        onFocus={() => {
          if (drag.current === null) read(startMonth(), true);
        }}
        onBlur={() => setCursor(null)}
        onPointerDown={(event) => {
          if (event.button === 0) drag.current = { x: event.clientX, view, moved: false };
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          drag.current = null;
          setPanning(false);
        }}
        onPointerLeave={(event) => {
          if (drag.current === null && !event.currentTarget.matches(":focus")) setCursor(null);
        }}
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
