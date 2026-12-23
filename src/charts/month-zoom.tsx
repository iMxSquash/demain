"use client";

import { Minus, Plus } from "@phosphor-icons/react/ssr";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { cubicBezier } from "motion/react";

import { useMotion } from "../app/motion-provider";
import { Amount } from "../components/amount";
import { buttonClass } from "../components/button-class";
import { Icon } from "../components/icon";
import { roundButtonClass } from "../components/round-button";
import { moveCursor } from "./cursor";
import { LineSample } from "./line-sample";
import {
  blendWindow,
  canZoomIn,
  fullWindow,
  isZoomed,
  panWindow,
  showMonth,
  stepWindow,
  zoomWindow,
  type MonthWindow,
  type ZoomDirection,
} from "./month-window";
import styles from "./simulation-chart.module.css";
import { tooltipLeft } from "./trajectory-geometry";
import { fillTemplate, type SimulationReading, type TextPart } from "./trajectory-types";

/**
 * The month axis of a comparison chart, zoomed and read by month (DESIGN.md section 20, "Zoom
 * and pan" and "Reading", and section 29, "Charts"), shared by its diagrams 1 and 2. The chart owns
 * the months shown and the month read (`useMonthView`), draws its geometry from them, then hands the
 * geometry to `useMonthReading` for the keyboard, the pointer and the wheel.
 */

export interface ZoomText {
  zoomIn: string;
  zoomOut: string;
  showAll: string;
  /** Name of the zoom controls, with `{chart}`. */
  zoomGroup: string;
  /** The months shown, with `{from}` and `{to}`. */
  range: string;
  /** The months shown once zoomed, with `{from}` and `{to}`. */
  showing: string;
}

// The plot and margins shared by the comparison charts (DESIGN.md section 29).
export const HEIGHT = 300;
export const TOP = 28;
export const BOTTOM = 36;
export const LEFT = 52;
export const MIN_LABEL_GAP = 52;
export const AXIS_LABEL_OFFSET = 8;
export const X_LABEL_BASELINE = 22;
export const BAND_RADIUS = 12;
const TIP_TOP = TOP + 8;

/** The names live in the right margin, wider when the chart has the room. */
export function rightMargin(width: number): number {
  if (width >= 900) return 168;
  return width >= 560 ? 120 : 108;
}

// React ids are not valid in every `url(#...)` reference.
export function svgId(id: string, suffix: string): string {
  return `${id.replace(/[^\w-]/g, "")}-${suffix}`;
}

const PAN_STEP = 1;
// Pixels of a pinch (ctrl and wheel) for one zoom step.
const WHEEL_ZOOM_STEP = 40;
const MS_PER_SECOND = 1000;

/**
 * The months shown and the month read. `setView` is instant; `glideTo` moves the months drawn to the
 * new view, from where they are when a zoom interrupts another.
 */
export function useMonthView(count: number) {
  const { duration, ease } = useMotion();
  const [view, showView] = useState<MonthWindow>(() => fullWindow(count));
  const [cursor, setCursor] = useState<number | null>(null);
  const [gliding, setGliding] = useState<MonthWindow | null>(null);
  const frame = useRef(0);
  // Stops with the chart, when its months change under it, and when its page is hidden: shown again,
  // the page keeps its state, which must not be a window between two months.
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      setGliding(null);
    },
    [count],
  );

  // A new range (another horizon) starts again on every month.
  const [shownCount, setShownCount] = useState(count);
  if (shownCount !== count) {
    setShownCount(count);
    showView(fullWindow(count));
    setCursor(null);
    setGliding(null);
  }

  function setView(target: MonthWindow) {
    cancelAnimationFrame(frame.current);
    setGliding(null);
    showView(target);
  }

  function glideTo(target: MonthWindow) {
    setView(target);
    if (duration.zoom === 0) return;
    const from = gliding ?? view;
    const progressAt = cubicBezier(...ease.zoom);
    const startedAt = performance.now();
    const draw = (now: number) => {
      const elapsed = Math.max(0, now - startedAt) / (duration.zoom * MS_PER_SECOND);
      if (elapsed >= 1) {
        setGliding(null);
        return;
      }
      setGliding(blendWindow(from, target, progressAt(elapsed)));
      frame.current = requestAnimationFrame(draw);
    };
    setGliding(from);
    frame.current = requestAnimationFrame(draw);
  }

  return { view, drawn: gliding ?? view, setView, glideTo, cursor, setCursor };
}

export interface MonthReadingInput extends ReturnType<typeof useMonthView> {
  count: number;
  plotRef: RefObject<HTMLDivElement | null>;
  /** Width in pixels of one month on the plot. */
  step: number;
  /** The month shown nearest to a horizontal position in the plot. */
  monthAt: (x: number) => number;
  /** The month the keyboard starts on. */
  startMonth: () => number;
  /** What the live region says when a month is read. */
  announcement: (index: number) => TextPart[];
}

export function useMonthReading({
  count,
  view,
  setView,
  glideTo,
  cursor,
  setCursor,
  plotRef,
  step,
  monthAt,
  startMonth,
  announcement,
}: MonthReadingInput) {
  const lastIndex = count - 1;
  const zoomed = isZoomed(view, count);
  const [announced, setAnnounced] = useState<TextPart[]>([]);
  const drag = useRef<{ x: number; view: MonthWindow; moved: boolean } | null>(null);
  // The months shown are not announced at every month a drag crosses.
  const [panning, setPanning] = useState(false);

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
      const centre = monthAt(event.clientX - left);
      setView(zoomWindow(view, count, wheel.current.zoom > 0 ? "out" : "in", centre));
      wheel.current.zoom = 0;
      return;
    }
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) && zoomed) {
      event.preventDefault();
      wheel.current.pan += event.deltaX;
      const months = step > 0 ? Math.trunc(wheel.current.pan / step) : 0;
      if (months === 0) return;
      setView(panWindow(view, count, months));
      wheel.current.pan -= months * step;
    }
  });
  useEffect(() => {
    const element = plotRef.current;
    if (element === null) return;
    const listener = (event: WheelEvent) =>
      handleWheel(event, element.getBoundingClientRect().left);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, [plotRef]);

  function read(index: number, announce: boolean) {
    setCursor(index);
    const shown = showMonth(view, index);
    if (shown !== view) setView(shown);
    if (announce) setAnnounced(announcement(index));
  }

  // A button moves the months on screen; a key is repeated, so it is instant (DESIGN section 29).
  const stepped = (direction: ZoomDirection) =>
    stepWindow(view, count, direction, cursor ?? undefined);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // Ctrl or Cmd with plus, minus or 0 zooms the page, Alt with an arrow goes back: the
    // browser's (WCAG 1.4.4).
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (event.shiftKey && (key === "ArrowLeft" || key === "ArrowRight")) {
      event.preventDefault();
      setView(panWindow(view, count, key === "ArrowRight" ? PAN_STEP : -PAN_STEP));
      return;
    }
    if (key === "+" || key === "=") {
      event.preventDefault();
      setView(stepped("in"));
      return;
    }
    if (key === "-" || key === "_") {
      event.preventDefault();
      setView(stepped("out"));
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
    return monthAt(event.clientX - event.currentTarget.getBoundingClientRect().left);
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
    if (!zoomed || step === 0) return;
    const months = Math.round((current.x - event.clientX) / step);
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

  const plotHandlers = {
    onKeyDown: handleKeyDown,
    // A click focuses the plot before it reads its month: only the keyboard starts on today.
    onFocus: () => {
      if (drag.current === null) read(startMonth(), true);
    },
    onBlur: () => setCursor(null),
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if (event.button === 0) drag.current = { x: event.clientX, view, moved: false };
    },
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: () => {
      drag.current = null;
      setPanning(false);
    },
    onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
      if (drag.current === null && !event.currentTarget.matches(":focus")) setCursor(null);
    },
  };

  return {
    view,
    plotRef,
    zoomed,
    announced,
    panning,
    zoom: (direction: ZoomDirection) => glideTo(stepped(direction)),
    showAll: () => glideTo(fullWindow(count)),
    plotHandlers,
  };
}

interface ZoomRowProps {
  /** Name of the chart the controls zoom. */
  label: string;
  view: MonthWindow;
  count: number;
  /** Labels of the first and last months shown. */
  range: { from: string; to: string };
  panning: boolean;
  text: ZoomText;
  onZoom: (direction: ZoomDirection) => void;
  onShowAll: () => void;
}

/** Zoom out, Zoom in, "Show all" and the months shown, above the plot. */
export function ZoomRow({
  label,
  view,
  count,
  range,
  panning,
  text,
  onZoom,
  onShowAll,
}: ZoomRowProps) {
  const zoomed = isZoomed(view, count);

  function zoomButton(direction: ZoomDirection, enabled: boolean) {
    const name = direction === "in" ? text.zoomIn : text.zoomOut;
    return (
      <button
        type="button"
        className={roundButtonClass("plain")}
        aria-label={name}
        data-tip={name}
        // Not `disabled`: the focus would fall to the page when the last step makes it useless.
        aria-disabled={enabled ? undefined : true}
        onClick={() => {
          if (enabled) onZoom(direction);
        }}
      >
        <Icon icon={direction === "in" ? Plus : Minus} />
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={fillTemplate(text.zoomGroup, { chart: label })}
      className={styles.zoom}
    >
      {zoomButton("out", zoomed)}
      {zoomButton("in", canZoomIn(view))}
      <button
        type="button"
        className={`${buttonClass("link")} ${styles.showAll ?? ""}`}
        aria-disabled={zoomed ? undefined : true}
        onClick={() => {
          if (zoomed) onShowAll();
        }}
      >
        {text.showAll}
      </button>
      <span aria-live={panning ? "off" : "polite"} className={styles.status}>
        {fillTemplate(zoomed ? text.showing : text.range, range)}
      </span>
    </div>
  );
}

interface ReadingTipProps {
  reading: Pick<SimulationReading, "month" | "kind" | "rows"> | null;
  /** The position each row draws the line of; none for a month every simulation shares. */
  positions: readonly number[];
  /** The month read: the tooltip goes after it, or before it when it would pass `width`. */
  from: number;
  to: number;
  width: number;
}

/** The glass tooltip of the month read, placed through the CSSOM (no style attribute). */
export function ReadingTip({ reading, positions, from, to, width }: ReadingTipProps) {
  const tipRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (tip === null) return;
    tip.style.left = `${tooltipLeft({ from, to }, tip.offsetWidth, width)}px`;
    tip.style.top = `${TIP_TOP}px`;
  }, [reading, from, to, width]);

  if (reading === null) return null;
  return (
    <div ref={tipRef} className={`glass ${styles.tip ?? ""}`}>
      <p className={styles.tipMonth}>{reading.month}</p>
      <p className={styles.tipKind}>{reading.kind}</p>
      {reading.rows.map((row, index) => {
        const position = positions[index];
        return (
          <p key={index} className={styles.tipRow}>
            {position === undefined ? null : <LineSample position={position} />}
            <span className={styles.tipName}>{row.label}</span>
            <span className={styles.tipValue}>
              <Amount>{row.value}</Amount>
            </span>
          </p>
        );
      })}
    </div>
  );
}
