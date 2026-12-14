"use client";

/**
 * Shared pieces of the attention page (Notebook 2, Section 3): one short sentence, its value vectors as points in the
 * plane, the scores of one head, a T × T heat map and the point plot.
 */

export { InTheCode, Mini } from "../dedup/shared";

export const WORDS = ["Lily", "found", "a", "small", "red", "ball"];
export const T = WORDS.length;

/** The value vector of every word (d_h = 2, so it can be drawn as a point). In Scene 1 the same points are x. */
export const VALUES: number[][] = [
  [-0.75, 0.6],
  [0.7, 0.75],
  [-0.2, -0.85],
  [0.85, -0.2],
  [0.35, -0.7],
  [-0.8, -0.35],
];

/** Scores q_t · k_s / √d_h of one head (row t = the query of word t), only s ≤ t is used. */
export const SCORES: number[][] = [
  [0],
  [2.0, 0.2],
  [0.3, 1.5, 0.5],
  [0.2, 0.1, 1.8, 0.6],
  [0.1, 0.0, 1.2, 1.4, 0.5],
  [0.4, 0.3, 0.8, 1.9, 2.2, 0.6],
].map((r) => [...r, ...new Array(T - r.length).fill(-Infinity)]);

export const pct = (w: number) => (w >= 0.9995 ? "100%" : w >= 0.99 ? `${(w * 100).toFixed(1)}%` : w < 0.005 ? "0%" : `${Math.round(w * 100)}%`);
export const fmt = (v: number, d = 1) => (v === -Infinity ? "−∞" : v.toFixed(d).replace("-", "−"));

/** A T × T matrix as a grid: rows are queries (the word that looks), columns are keys (the word looked at). */
export function Heatmap({
  m,
  kind,
  row,
  cell,
  onCell,
  label,
  words = WORDS,
  size = 44,
}: {
  m: number[][];
  kind: "weight" | "score";
  row?: number;
  cell?: [number, number];
  onCell?: (t: number, s: number) => void;
  label: string;
  words?: string[];
  size?: number;
}) {
  const n = m.length;
  const finite = m.flat().filter((v) => Number.isFinite(v));
  const lo = Math.min(0, ...finite);
  const hi = Math.max(1e-9, ...finite);
  const bg = (v: number) => {
    if (kind === "weight") return `color-mix(in srgb, var(--v) ${Math.round(v * 85)}%, var(--surface))`;
    const a = (v - lo) / (hi - lo || 1);
    return `color-mix(in srgb, var(--k) ${Math.round(a * 70)}%, var(--surface))`;
  };
  return (
    <div className="min-w-0">
      <div className="mb-1 text-[13px] font-semibold text-ink-2">{label}</div>
      <div className="overflow-x-auto">
        <table className="border-separate" style={{ borderSpacing: 2 }} aria-label={label}>
          <thead>
            <tr>
              <th className="pr-1 text-right align-bottom text-[11px] font-normal text-ink-3">looks at →</th>
              {words.slice(0, n).map((w, s) => (
                <th key={s} className="px-0.5 pb-0.5 text-center align-bottom text-[11.5px] font-medium text-ink-2" style={{ width: size }}>
                  {w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.map((r, t) => (
              <tr key={t} data-row={t}>
                <th
                  className="pr-1.5 text-right text-[12px] font-medium"
                  style={{ color: row === t ? "var(--q)" : "var(--ink-2)", fontWeight: row === t ? 700 : 500 }}
                >
                  {words[t]}
                </th>
                {r.map((v, s) => {
                  const masked = v === -Infinity || (kind === "weight" && s > t);
                  const sel = cell && cell[0] === t && cell[1] === s;
                  return (
                    <td key={s} className="p-0">
                      <button
                        type="button"
                        data-cell={`${t}-${s}`}
                        disabled={!onCell}
                        onClick={() => onCell?.(t, s)}
                        aria-label={`${words[t]} → ${words[s]}: ${masked ? (kind === "score" ? "masked" : "0") : kind === "weight" ? pct(v) : fmt(v)}`}
                        className={`sb-focus flex items-center justify-center rounded ${masked ? "font-sans" : "font-mono"} text-[11.5px] tabular-nums disabled:cursor-default`}
                        style={{
                          width: size,
                          height: Math.round(size * 0.72),
                          background: masked
                            ? "repeating-linear-gradient(135deg, var(--surface-2) 0 4px, var(--grid) 4px 6px)"
                            : bg(v),
                          color: masked ? "var(--ink-3)" : "var(--ink)",
                          outline: sel ? "2px solid var(--q)" : row === t ? "1px solid color-mix(in srgb, var(--q) 45%, transparent)" : undefined,
                          outlineOffset: sel ? 1 : 0,
                          cursor: onCell ? "pointer" : "default",
                        }}
                      >
                        {masked ? (kind === "score" ? "−∞" : "0") : kind === "weight" ? pct(v) : fmt(v)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The value vectors as points, and the output of one row as the weighted average (a diamond) with spokes. */
export function PointsPlot({
  weights,
  row,
  onPick,
  showOutputs = false,
  outputs,
}: {
  weights?: number[];
  row?: number;
  onPick?: (t: number) => void;
  showOutputs?: boolean;
  outputs?: number[][];
}) {
  const W = 300;
  const P = 24;
  const X = (v: number) => P + ((v + 1.1) / 2.2) * (W - 2 * P);
  const Y = (v: number) => P + ((1.1 - v) / 2.2) * (W - 2 * P);
  const out = weights ? [0, 1].map((d) => weights.reduce((a, w, s) => a + w * VALUES[s][d], 0)) : undefined;
  return (
    <svg viewBox={`0 0 ${W} ${W}`} className="h-auto w-full max-w-[300px]" role="img" aria-label="value vectors as points">
      <line x1={X(-1.1)} x2={X(1.1)} y1={Y(0)} y2={Y(0)} stroke="var(--grid)" />
      <line x1={X(0)} x2={X(0)} y1={Y(-1.1)} y2={Y(1.1)} stroke="var(--grid)" />
      {out &&
        weights!.map((w, s) =>
          w > 0.003 ? (
            <line key={s} x1={X(out[0])} y1={Y(out[1])} x2={X(VALUES[s][0])} y2={Y(VALUES[s][1])} stroke="var(--v)" strokeWidth={0.6 + w * 7} strokeOpacity={0.35 + w * 0.5} />
          ) : null,
        )}
      {showOutputs &&
        outputs?.map((o, t) => <rect key={t} x={X(o[0]) - 3.5} y={Y(o[1]) - 3.5} width={7} height={7} transform={`rotate(45 ${X(o[0])} ${Y(o[1])})`} fill="var(--ink-3)" opacity={0.6} />)}
      {VALUES.map((v, s) => {
        const used = !weights || weights[s] > 0.003;
        return (
          <g key={s} onClick={() => onPick?.(s)} style={{ cursor: onPick ? "pointer" : "default" }} data-point={s}>
            <circle cx={X(v[0])} cy={Y(v[1])} r={s === row ? 7 : 5.5} fill={used ? "var(--v)" : "var(--surface-2)"} stroke={used ? "var(--v)" : "var(--axis)"} strokeWidth={1.5} />
            <text x={X(v[0])} y={Y(v[1]) - 10} textAnchor="middle" fontSize={12.5} fontWeight={s === row ? 700 : 500} fill={used ? "var(--ink)" : "var(--ink-3)"}>
              {WORDS[s]}
            </text>
          </g>
        );
      })}
      {out && (
        <rect
          x={X(out[0]) - 7}
          y={Y(out[1]) - 7}
          width={14}
          height={14}
          transform={`rotate(45 ${X(out[0])} ${Y(out[1])})`}
          fill="var(--predict)"
          stroke="var(--ink)"
          strokeWidth={1}
        />
      )}
    </svg>
  );
}
