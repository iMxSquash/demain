"use client";

import { useId, type ReactNode } from "react";

import { useAmountsHidden } from "../components/amount";
import { formatAxisAmount } from "./axis-format";
import {
  AXIS_LABEL_OFFSET,
  HEIGHT,
  X_LABEL_BASELINE,
  ZoomRow,
  type useMonthReading,
  type ZoomText,
} from "./month-zoom";
import styles from "./simulation-chart.module.css";
import { ReadingStatus } from "./text-parts";
import type { TrajectoryGeometry } from "./trajectory-geometry";
import { fillTemplate, type SimulationData } from "./trajectory-types";

interface ComparisonFrameProps {
  /** Name of the chart, on its zoom controls. */
  label: string;
  /** Name of the plot, to which the months shown are added. */
  plotName: string;
  months: SimulationData["months"];
  reading: ReturnType<typeof useMonthReading>;
  width: number;
  hint: string;
  text: ZoomText & { estimateNote?: string };
  legend: string;
  /** The tooltip of the month read, over the drawing. */
  tip: ReactNode;
  /** The drawing, inside the SVG. */
  children: ReactNode;
}

/** What surrounds the drawing of both comparison charts: zoom controls, plot, legend and status. */
export function ComparisonFrame({
  label,
  plotName,
  months,
  reading,
  width,
  hint,
  text,
  legend,
  tip,
  children,
}: ComparisonFrameProps) {
  const { view, plotRef } = reading;
  const hintId = useId();
  const range = {
    from: months[view.first]?.label ?? "",
    to: months[view.last]?.label ?? "",
  };
  const plotLabel = `${plotName}, ${fillTemplate(text.range, range)}`;

  return (
    <div data-chart="" className={styles.root}>
      <ZoomRow
        label={label}
        view={view}
        count={months.length}
        range={range}
        panning={reading.panning}
        text={text}
        onZoom={reading.zoom}
        onShowAll={reading.showAll}
      />

      <div
        ref={plotRef}
        role="group"
        aria-label={text.estimateNote ? `${plotLabel}. ${text.estimateNote}` : plotLabel}
        aria-describedby={hintId}
        tabIndex={0}
        className={styles.plot}
        data-zoomed={reading.zoomed ? "" : undefined}
        {...reading.plotHandlers}
      >
        <svg
          aria-hidden="true"
          focusable="false"
          width={width}
          height={HEIGHT}
          className={styles.svg}
        >
          {children}
        </svg>
        {tip}
      </div>

      <p className={styles.legend}>{legend}</p>
      <ReadingStatus hintId={hintId} hint={hint} announced={reading.announced} />
    </div>
  );
}

interface AmountAxisProps {
  plot: TrajectoryGeometry["plot"];
  ticks: TrajectoryGeometry["yTicks"];
  currency: string;
  locale: string;
}

/** The horizontal grid and its amounts, blurred under "Hide amounts". */
export function AmountAxis({ plot, ticks, currency, locale }: AmountAxisProps) {
  const isHidden = useAmountsHidden();
  return ticks.map((tick) => (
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
  ));
}

interface MonthAxisProps {
  plot: TrajectoryGeometry["plot"];
  ticks: TrajectoryGeometry["xTicks"];
  months: SimulationData["months"];
}

/** The names of the months under the plot. */
export function MonthAxis({ plot, ticks, months }: MonthAxisProps) {
  return ticks.map((tick) => (
    <text
      key={months[tick.index]?.key}
      x={tick.x}
      y={plot.bottom + X_LABEL_BASELINE}
      textAnchor={tick.anchor}
    >
      {months[tick.index]?.tickLabel}
    </text>
  ));
}
