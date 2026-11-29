"use client";

import { useEffect, useRef, useState } from "react";
import type { HistoryPoint, Policy } from "../lib/types";
import { formatClock } from "../lib/format";

type Series = { policy: Policy; label: string; points: HistoryPoint[] };

type Props = {
  title: string;
  subtitle: string;
  series: Series[];
  value: (p: HistoryPoint) => number;
  format: (v: number) => string;
  fixedMax?: number;
};

const HEIGHT = 180;
const PAD = { top: 20, right: 14, bottom: 24, left: 40 };

/** Smallest "nice" axis max >= v that splits into 4 whole-number gridlines. */
function niceMax(v: number) {
  if (v <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [0.4, 0.8, 1.2, 2, 4, 6, 8, 10, 12]) {
    if (m * step >= v && Number.isInteger((m * step) / 4)) return m * step;
  }
  return 20 * step;
}

export default function TrendChart({ title, subtitle, series, value, format, fixedMax }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ticks = series[0]?.points.map((p) => p.tick) ?? [];
  const n = ticks.length;
  const allValues = series.flatMap((s) => s.points.map(value));
  const yMax = fixedMax ?? niceMax(Math.max(0, ...allValues));
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;

  const x = (i: number) => PAD.left + (n <= 1 ? innerW : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (Math.min(v, yMax) / yMax) * innerH;
  const gridValues = [0, yMax / 4, yMax / 2, (yMax * 3) / 4, yMax];

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (n === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * width;
    const i = Math.round(((px - PAD.left) / innerW) * (n - 1));
    setHoverIdx(Math.max(0, Math.min(n - 1, i)));
  };

  const idx = hoverIdx !== null && hoverIdx < n ? hoverIdx : null;
  const last = n - 1;

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <ul className="chart-legend">
          {series.map((s) => {
            const p = s.points[idx ?? last];
            return (
              <li key={s.policy}>
                <span className={`line-key policy-${s.policy}`} aria-hidden />
                {s.label}
                <strong>{p ? format(value(p)) : "—"}</strong>
              </li>
            );
          })}
        </ul>
      </figcaption>

      <div ref={wrapRef} className="chart-body">
        <svg
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          role="img"
          aria-label={`${title}: ${series
            .map((s) => `${s.label} ${s.points[last] ? format(value(s.points[last])) : "no data"}`)
            .join(", ")}`}
          onMouseMove={onMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {gridValues.map((g) => (
            <g key={g}>
              <line className="grid" x1={PAD.left} x2={width - PAD.right} y1={y(g)} y2={y(g)} />
              <text className="axis-text" x={PAD.left - 8} y={y(g)} dy="0.32em" textAnchor="end">
                {format(g)}
              </text>
            </g>
          ))}
          {n > 1 ? (
            <>
              <text className="axis-text" x={PAD.left} y={HEIGHT - 6}>
                {formatClock(ticks[0])}
              </text>
              <text className="axis-text" x={width - PAD.right} y={HEIGHT - 6} textAnchor="end">
                {formatClock(ticks[last])}
              </text>
            </>
          ) : null}

          {series.map((s) => {
            if (s.points.length < 2) return null;
            const d = s.points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value(p)).toFixed(1)}`).join("");
            const end = s.points[s.points.length - 1];
            const baseY = (PAD.top + innerH).toFixed(1);
            const area = `${d}L${x(s.points.length - 1).toFixed(1)},${baseY}L${x(0).toFixed(1)},${baseY}Z`;
            return (
              <g key={s.policy} className={`series policy-${s.policy}`}>
                {s.policy === "smart" ? <path className="series-area" d={area} /> : null}
                <path className="series-line" d={d} />
                <circle className="series-dot" cx={x(s.points.length - 1)} cy={y(value(end))} r={4} />
              </g>
            );
          })}

          {idx !== null ? (
            <g className="crosshair">
              <line x1={x(idx)} x2={x(idx)} y1={PAD.top} y2={PAD.top + innerH} />
              {series.map((s) =>
                s.points[idx] ? (
                  <circle
                    key={s.policy}
                    className={`series-dot policy-${s.policy}`}
                    cx={x(idx)}
                    cy={y(value(s.points[idx]))}
                    r={4}
                  />
                ) : null,
              )}
              <text className="axis-text crosshair-label" x={x(idx)} y={PAD.top - 8} textAnchor="middle">
                {formatClock(ticks[idx])}
              </text>
            </g>
          ) : null}
        </svg>
      </div>
    </figure>
  );
}
