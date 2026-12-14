"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { CalDate, CurrencyCode, LedgerDay } from "@/lib/forecast";
import { formatCompact, formatDay, formatMoney } from "@/lib/format";

export interface ChartPoint {
  date: CalDate;
  balance: number;
}

export interface ChartSeries {
  id: string;
  label: string;
  kind: "base" | "scenario";
  points: ChartPoint[];
}

export interface BalanceChartProps {
  /** Accessible name, e.g. "Daily balance for the next 90 days". */
  label: string;
  series: ChartSeries[];
  floor: number;
  currency: CurrencyCode;
  /** Days whose income and bills are marked on the first series. */
  ledger?: LedgerDay[];
}

const PAD = { top: 16, right: 16, bottom: 28, left: 72 };

/** Axis values on round numbers (1, 2 or 5 times a power of ten) covering the range in about four steps. */
function niceTicks(min: number, max: number): number[] {
  const rough = Math.max(max - min, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5, 10].find((m) => m * power >= rough) ?? 10) * power;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(Math.round(v));
  return ticks;
}
const DEFAULT_WIDTH = 720;

function useWidth() {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** Daily balance as a step line with the floor, income and bill markers, and a keyboard-readable cursor. */
export function BalanceChart({ label, series, floor, currency, ledger }: BalanceChartProps) {
  const { ref, width } = useWidth();
  const [cursor, setCursor] = useState<number | null>(null);
  const height = width < 480 ? 240 : 300;
  const primary = series[0];
  const count = primary?.points.length ?? 0;
  if (!primary || count === 0) return null;

  const all = series.flatMap((s) => s.points.map((p) => p.balance));
  const low = Math.min(floor, ...all);
  const high = Math.max(floor, ...all);
  const span = Math.max(high - low, 1);
  const min = low - span * 0.08;
  const max = high + span * 0.08;
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number): number => PAD.left + (count === 1 ? plotW / 2 : (i / (count - 1)) * plotW);
  const y = (balance: number): number => PAD.top + (1 - (balance - min) / (max - min)) * plotH;

  const path = (points: ChartPoint[]): string =>
    points
      .map((p, i) => (i === 0 ? `M${x(0)} ${y(p.balance)}` : `L${x(i)} ${y(points[i - 1].balance)} L${x(i)} ${y(p.balance)}`))
      .join(" ");

  const yTicks = niceTicks(min, max);
  const xTickCount = width < 480 ? 3 : 5;
  const xTicks = Array.from({ length: xTickCount }, (_, n) => Math.round((n * (count - 1)) / (xTickCount - 1)));

  const indexAt = (clientX: number, svg: SVGSVGElement): number => {
    const rect = svg.getBoundingClientRect();
    const ratio = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
    const px = ratio * width;
    return Math.min(count - 1, Math.max(0, Math.round(((px - PAD.left) / plotW) * (count - 1))));
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const current = cursor ?? 0;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = Math.min(count - 1, current + 1);
    else if (event.key === "ArrowLeft") next = Math.max(0, current - 1);
    else if (event.key === "PageDown") next = Math.min(count - 1, current + 7);
    else if (event.key === "PageUp") next = Math.max(0, current - 7);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    if (next === null) return;
    event.preventDefault();
    setCursor(next);
  };

  const day = cursor !== null ? ledger?.[cursor] : undefined;
  const readout =
    cursor === null
      ? "Move over the chart or use the arrow keys to read a day."
      : `${formatDay(primary.points[cursor].date)}: ${series
          .map((s) => `${series.length > 1 ? `${s.label} ` : ""}${formatMoney(s.points[cursor].balance, currency)}`)
          .join(", ")}${day && day.entries.length > 0 ? `. ${day.entries.map((e) => `${e.label} ${formatMoney(e.amount, currency)}`).join(", ")}` : ""}`;

  return (
    <div className="rw-chart">
      <svg
        ref={ref}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setCursor(null)}
        onPointerMove={(event: PointerEvent<SVGSVGElement>) => setCursor(indexAt(event.clientX, event.currentTarget))}
        onPointerLeave={() => setCursor(null)}
      >
        {yTicks.map((tick) => (
          <g key={tick}>
            <line className="rw-chart__grid" x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} />
            <text className="rw-chart__axis" x={PAD.left - 8} y={y(tick) + 4} textAnchor="end">
              {formatCompact(tick, currency)}
            </text>
          </g>
        ))}
        {xTicks.map((index, n) => (
          <text
            key={index}
            className="rw-chart__axis"
            x={x(index)}
            y={height - 8}
            textAnchor={n === 0 ? "start" : n === xTicks.length - 1 ? "end" : "middle"}
          >
            {formatDay(primary.points[index].date, { weekday: false, year: false })}
          </text>
        ))}
        <line className="rw-chart__floor" x1={PAD.left} x2={width - PAD.right} y1={y(floor)} y2={y(floor)} />
        <text className="rw-chart__floor-label" x={width - PAD.right} y={y(floor) - 6} textAnchor="end">
          Floor
        </text>
        {series.map((s) => (
          <path key={s.id} className={`rw-chart__line rw-chart__line--${s.kind}`} d={path(s.points)} />
        ))}
        {ledger?.map((entry, i) => {
          const income = entry.entries.some((e) => e.amount > 0);
          const bill = entry.entries.some((e) => e.amount < 0);
          const cx = x(i);
          const cy = y(primary.points[i].balance);
          return (
            <g key={entry.date}>
              {income ? <polygon className="rw-chart__in" points={`${cx},${cy - 12} ${cx - 5},${cy - 4} ${cx + 5},${cy - 4}`} /> : null}
              {bill ? <polygon className="rw-chart__out" points={`${cx},${cy + 12} ${cx - 5},${cy + 4} ${cx + 5},${cy + 4}`} /> : null}
            </g>
          );
        })}
        {cursor !== null ? <line className="rw-chart__cursor" x1={x(cursor)} x2={x(cursor)} y1={PAD.top} y2={height - PAD.bottom} /> : null}
      </svg>
      <p className="rw-chart__readout rw-muted" aria-live="polite">
        {readout}
      </p>
      <ul className="rw-legend">
        {series.map((s) => (
          <li key={s.id}>
            <svg viewBox="0 0 28 12" aria-hidden="true">
              <line className={`rw-chart__line rw-chart__line--${s.kind}`} x1="1" x2="27" y1="6" y2="6" />
            </svg>
            {s.label}
          </li>
        ))}
        <li>
          <svg viewBox="0 0 28 12" aria-hidden="true">
            <line className="rw-chart__floor" x1="1" x2="27" y1="6" y2="6" />
          </svg>
          Floor
        </li>
        {ledger ? (
          <>
            <li>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <polygon className="rw-chart__in" points="6,1 1,10 11,10" />
              </svg>
              Income
            </li>
            <li>
              <svg viewBox="0 0 12 12" aria-hidden="true">
                <polygon className="rw-chart__out" points="6,11 1,2 11,2" />
              </svg>
              Bills
            </li>
          </>
        ) : null}
      </ul>
    </div>
  );
}
