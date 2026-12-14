"use client";

import { scaleLinear, scaleLog } from "d3-scale";
import { line as d3line } from "d3-shape";
import { useId, useState } from "react";
import { useWidth } from "@/lib/useSize";

/**
 * A line chart following the course's chart rules: one y-axis, 2px lines, >=8px markers, hairline grid, legend for
 * >=2 series, a crosshair + tooltip on hover (and keyboard), and a table view.
 */

export type Point = { x: number; y: number | null };
export type Series = {
  id: string;
  label: string;
  color: string;
  points: Point[];
  mode?: "line" | "markers" | "line+markers";
  dash?: string;
  width?: number;
  opacity?: number;
  /** marker shape for "markers" mode, so that overlapping series stay distinguishable without colour */
  marker?: "circle" | "cross" | "square";
  hideInLegend?: boolean;
};

export type Band = { x0: number; x1: number; label?: string };

export function LineChart({
  series,
  height = 280,
  xLabel,
  yLabel,
  xDomain,
  yDomain,
  xLog = false,
  xFormat = (v) => fmt(v),
  yFormat = (v) => fmt(v),
  xTicks = 6,
  yTicks = 5,
  bands = [],
  vlines = [],
  hline,
  title,
  caption,
  ariaLabel,
  hoverX: hoverXProp,
  onHoverX,
  showTableToggle = true,
}: {
  /** controlled crosshair, to synchronise several charts that share an x-axis */
  hoverX?: number | null;
  onHoverX?: (x: number | null) => void;
  showTableToggle?: boolean;
  series: Series[];
  height?: number;
  xLabel?: string;
  yLabel?: string;
  xDomain?: [number, number];
  yDomain?: [number, number];
  xLog?: boolean;
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
  xTicks?: number;
  yTicks?: number;
  bands?: Band[];
  vlines?: { x: number; label?: string }[];
  hline?: { y: number; label?: string };
  title?: React.ReactNode;
  caption?: React.ReactNode;
  ariaLabel?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const clipId = `clip-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [localHover, setLocalHover] = useState<number | null>(null);
  const hoverX = hoverXProp !== undefined ? hoverXProp : localHover;
  const setHoverX = onHoverX ?? setLocalHover;
  const [table, setTable] = useState(false);
  const m = { top: 12, right: 18, bottom: 44, left: 58 };
  const iw = Math.max(50, width - m.left - m.right);
  const ih = height - m.top - m.bottom;

  const all = series.flatMap((s) => s.points.filter((p) => p.y !== null && Number.isFinite(p.y)));
  const xd: [number, number] = xDomain ?? [Math.min(...all.map((p) => p.x)), Math.max(...all.map((p) => p.x))];
  let yd: [number, number] = yDomain ?? [Math.min(...all.map((p) => p.y!)), Math.max(...all.map((p) => p.y!))];
  if (!yDomain) {
    const pad = (yd[1] - yd[0]) * 0.08 || 1;
    yd = [yd[0] - pad, yd[1] + pad];
  }
  const x = xLog ? scaleLog().domain(xd).range([0, iw]) : scaleLinear().domain(xd).range([0, iw]);
  const y = scaleLinear().domain(yd).range([ih, 0]).nice(yTicks);

  const paths = series.map(
    (s) =>
      d3line<Point>()
        .defined((p) => p.y !== null && Number.isFinite(p.y))
        .x((p) => x(p.x))
        .y((p) => y(p.y!))(s.points) ?? "",
  );

  // the hovered x: snap to the nearest x of any series
  const xs = Array.from(new Set(all.map((p) => p.x))).sort((a, b) => a - b);
  const nearest = (px: number) => {
    const target = x.invert(px);
    let best = xs[0];
    for (const v of xs) if (Math.abs(v - target) < Math.abs(best - target)) best = v;
    return best;
  };
  const valueAt = (s: Series, xv: number) => {
    let best: Point | null = null;
    for (const p of s.points) if (p.y !== null && (best === null || Math.abs(p.x - xv) < Math.abs(best.x - xv))) best = p;
    return best && Math.abs(best.x - xv) <= (xd[1] - xd[0]) * 0.02 + 1e-12 ? best.y : null;
  };

  const legend = series.filter((s) => !s.hideInLegend);
  const nx = Math.max(2, Math.min(xTicks, Math.floor(iw / 75))); // fewer ticks on narrow screens
  const xt = xLog ? (x as ReturnType<typeof scaleLog>).ticks(nx) : (x as ReturnType<typeof scaleLinear>).ticks(nx);
  const yt = y.ticks(yTicks);

  return (
    <figure className="not-prose m-0 w-full min-w-0">
      {(title || legend.length > 1) && (
        <div className="mb-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
          {title && <div className="text-[15px] font-semibold text-ink">{title}</div>}
          {legend.length > 1 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-ink-2">
              {legend.map((s) => (
                <li key={s.id} className="flex items-center gap-1.5">
                  <LegendSwatch s={s} />
                  {s.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div ref={ref} className="relative w-full min-w-0 overflow-hidden">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel ?? (typeof title === "string" ? title : "line chart")}
          className="block touch-none select-none"
          onPointerMove={(e) => {
            const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            const px = e.clientX - r.left - m.left;
            setHoverX(px < -10 || px > iw + 10 ? null : nearest(Math.max(0, Math.min(iw, px))));
          }}
          onPointerLeave={() => setHoverX(null)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (!xs.length) return;
            const i = hoverX === null ? -1 : xs.indexOf(hoverX);
            if (e.key === "ArrowRight") setHoverX(xs[Math.min(xs.length - 1, i + 1)]);
            else if (e.key === "ArrowLeft") setHoverX(xs[Math.max(0, i - 1)]);
            else return;
            e.preventDefault();
          }}
          onBlur={() => setHoverX(null)}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={-6} y={-2} width={iw + 12} height={ih + 4} />
            </clipPath>
          </defs>
          <g transform={`translate(${m.left},${m.top})`}>
            {bands.map((b, i) => (
              <g key={i}>
                <rect x={x(b.x0)} y={0} width={Math.max(0, x(b.x1) - x(b.x0))} height={ih} fill="var(--surface-2)" />
                {b.label && (
                  <text x={x(b.x0) + 6} y={14} fontSize={12} fill="var(--ink-3)">
                    {b.label}
                  </text>
                )}
              </g>
            ))}
            {yt.map((t) => (
              <g key={t}>
                <line x1={0} x2={iw} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
                <text x={-8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill="var(--ink-2)" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {yFormat(t)}
                </text>
              </g>
            ))}
            <line x1={0} x2={iw} y1={ih} y2={ih} stroke="var(--axis)" strokeWidth={1} />
            {xt.map((t) => (
              <text key={t} x={x(t)} y={ih + 18} textAnchor="middle" fontSize={12} fill="var(--ink-2)" style={{ fontVariantNumeric: "tabular-nums" }}>
                {xFormat(t)}
              </text>
            ))}
            {xLabel && (
              <text x={iw / 2} y={ih + 38} textAnchor="middle" fontSize={12.5} fill="var(--ink-2)">
                {xLabel}
              </text>
            )}
            {yLabel && (
              <text transform={`translate(${-44},${ih / 2}) rotate(-90)`} textAnchor="middle" fontSize={12.5} fill="var(--ink-2)">
                {yLabel}
              </text>
            )}
            {hline && (
              <g>
                <line x1={0} x2={iw} y1={y(hline.y)} y2={y(hline.y)} stroke="var(--axis)" strokeWidth={1.5} />
                {hline.label && (
                  <text x={iw - 4} y={y(hline.y) - 5} textAnchor="end" fontSize={12} fill="var(--ink-3)">
                    {hline.label}
                  </text>
                )}
              </g>
            )}
            {vlines.map((v, i) => (
              <g key={i}>
                <line x1={x(v.x)} x2={x(v.x)} y1={0} y2={ih} stroke="var(--axis)" strokeWidth={1} />
                {v.label && (
                  <text x={x(v.x) + 4} y={12} fontSize={12} fill="var(--ink-3)">
                    {v.label}
                  </text>
                )}
              </g>
            ))}
            {series.map((s, si) => {
              const mode = s.mode ?? "line";
              return (
                <g key={s.id} opacity={s.opacity ?? 1} clipPath={`url(#${clipId})`}>
                  {mode !== "markers" && (
                    <path d={paths[si]} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
                  )}
                  {mode !== "line" &&
                    s.points.map((p, i) =>
                      p.y === null ? null : <Marker key={i} cx={x(p.x)} cy={y(p.y)} color={s.color} shape={s.marker ?? "circle"} />,
                    )}
                </g>
              );
            })}
            {hoverX !== null && (
              <g pointerEvents="none">
                <line x1={x(hoverX)} x2={x(hoverX)} y1={0} y2={ih} stroke="var(--ink-3)" strokeWidth={1} />
                {series.map((s) => {
                  const v = valueAt(s, hoverX);
                  return v === null ? null : (
                    <circle key={s.id} cx={x(hoverX)} cy={y(v)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
                  );
                })}
              </g>
            )}
          </g>
        </svg>
        {hoverX !== null && (
          <Tooltip left={m.left + x(hoverX)} width={width}>
            <div className="mb-1 font-medium text-ink">
              {xLabel ? `${xLabel}: ` : ""}
              {xFormat(hoverX)}
            </div>
            {series
              .filter((s) => !s.hideInLegend)
              .map((s) => {
                const v = valueAt(s, hoverX);
                return v === null ? null : (
                  <div key={s.id} className="flex items-center gap-2">
                    <LegendSwatch s={s} />
                    <span className="text-ink-2">{s.label}</span>
                    <span className="ml-auto pl-3 font-mono tabular-nums text-ink">{yFormat(v)}</span>
                  </div>
                );
              })}
          </Tooltip>
        )}
      </div>
      <div className="mt-1 flex items-start justify-between gap-4">
        {caption ? <figcaption className="text-[13.5px] leading-snug text-ink-2">{caption}</figcaption> : <span />}
        {showTableToggle && (
          <button onClick={() => setTable(!table)} className="sb-focus shrink-0 text-[12.5px] text-ink-3 underline underline-offset-2 hover:text-ink-2">
            {table ? "hide table" : "table view"}
          </button>
        )}
      </div>
      {table && <DataTable series={legend} xs={xs} valueAt={valueAt} xLabel={xLabel} xFormat={xFormat} yFormat={yFormat} />}
    </figure>
  );
}

function Marker({ cx, cy, color, shape }: { cx: number; cy: number; color: string; shape: "circle" | "cross" | "square" }) {
  if (shape === "cross")
    return (
      <g stroke={color} strokeWidth={2} strokeLinecap="round">
        <line x1={cx - 4} y1={cy - 4} x2={cx + 4} y2={cy + 4} />
        <line x1={cx - 4} y1={cy + 4} x2={cx + 4} y2={cy - 4} />
      </g>
    );
  if (shape === "square") return <rect x={cx - 4} y={cy - 4} width={8} height={8} fill={color} stroke="var(--surface)" strokeWidth={1.5} />;
  return <circle cx={cx} cy={cy} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />;
}

function LegendSwatch({ s }: { s: Series }) {
  const mode = s.mode ?? "line";
  return (
    <svg width="18" height="10" aria-hidden className="shrink-0">
      {mode !== "markers" && <line x1="1" x2="17" y1="5" y2="5" stroke={s.color} strokeWidth={2.4} strokeDasharray={s.dash ? "4 3" : undefined} />}
      {mode !== "line" && <Marker cx={9} cy={5} color={s.color} shape={s.marker ?? "circle"} />}
    </svg>
  );
}

export function Tooltip({ left, width, children, top = 8 }: { left: number; width: number; children: React.ReactNode; top?: number }) {
  const flip = left > width * 0.62;
  return (
    <div
      className="pointer-events-none absolute z-10 min-w-[180px] rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-lg"
      style={{ top, left: flip ? undefined : left + 14, right: flip ? width - left + 14 : undefined }}
    >
      {children}
    </div>
  );
}

function DataTable({
  series,
  xs,
  valueAt,
  xLabel,
  xFormat,
  yFormat,
}: {
  series: Series[];
  xs: number[];
  valueAt: (s: Series, x: number) => number | null;
  xLabel?: string;
  xFormat: (v: number) => string;
  yFormat: (v: number) => string;
}) {
  const step = Math.max(1, Math.ceil(xs.length / 60));
  const rows = xs.filter((_, i) => i % step === 0 || i === xs.length - 1);
  return (
    <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line">
      <table className="w-full text-[13px]">
        <thead className="sticky top-0 bg-surface-2 text-left text-ink-2">
          <tr>
            <th className="px-3 py-1.5 font-medium">{xLabel ?? "x"}</th>
            {series.map((s) => (
              <th key={s.id} className="px-3 py-1.5 font-medium">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {rows.map((xv) => (
            <tr key={xv} className="border-t border-line">
              <td className="px-3 py-1">{xFormat(xv)}</td>
              {series.map((s) => {
                const v = valueAt(s, xv);
                return (
                  <td key={s.id} className="px-3 py-1">
                    {v === null ? "–" : yFormat(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function fmt(v: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}G`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(v / 1e3).toFixed(0)}k`;
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toPrecision(2);
}
