"use client";

import { useEffect, useMemo, useState } from "react";
import { denseFromPairs, probMatrix, type BigramData } from "@/lib/math/bigram";

export { InTheCode, Mini } from "../dedup/shared";

/**
 * Shared pieces of the Notebook 1 pages: the corpus counts (tools/export_bigram.py), a probability map in the style
 * of the notebook's heat map (Section 4.4), and small text helpers.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const END = "|";
export const PUNCT = ".,!?;:\"'()";

export type Corpus = {
  d: BigramData;
  V: number;
  chars: string;
  N: Float64Array;
  M: Float64Array;
  /** p(b | a) with α = 1, as in the notebook */
  P: Float64Array;
  /** pair counts of the first n training characters */
  prefixN: Record<string, Float64Array>;
  vocab: Set<string>;
  idx: (c: string) => number;
  /** a–z and the space: the rows and columns of the notebook's heat map */
  letters: number[];
};

let cache: Promise<BigramData | "missing"> | null = null;
function load(): Promise<BigramData | "missing"> {
  if (!cache)
    cache = fetch(`${BASE}/data/bigram/bigram.json`)
      .then((r): Promise<BigramData | "missing"> | "missing" => (r.ok ? (r.json() as Promise<BigramData>) : "missing"))
      .catch((): "missing" => "missing");
  return cache;
}

export function useCorpus(): Corpus | null | "missing" {
  const [d, setD] = useState<BigramData | null | "missing">(null);
  useEffect(() => {
    let live = true;
    load().then((v) => live && setD(v));
    return () => {
      live = false;
    };
  }, []);
  return useMemo(() => {
    if (d === null || d === "missing") return d;
    const V = d.V;
    const N = Float64Array.from(d.N);
    const prefixN: Record<string, Float64Array> = { all: N };
    for (const [n, p] of Object.entries(d.prefixes)) prefixN[n] = denseFromPairs(p.pairs, V);
    const idx = (c: string) => d.chars.indexOf(c);
    return {
      d,
      V,
      chars: d.chars,
      N,
      M: Float64Array.from(d.M),
      P: probMatrix(N, V, 1),
      prefixN,
      vocab: new Set(d.words.vocab),
      idx,
      letters: [..."abcdefghijklmnopqrstuvwxyz "].map(idx),
    };
  }, [d]);
}

export function Loading({ corpus }: { corpus: null | "missing" }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 text-[14px] text-ink-3" role="status">
      {corpus === "missing" ? "The story counts could not be loaded (data/bigram/bigram.json)." : "Loading the counts of 16 million characters …"}
    </div>
  );
}

/** How a character is shown: the space as ␣, the line break as ↵, the story separator as |. */
export const shown = (c: string) => (c === " " ? "␣" : c === "\n" ? "↵" : c);
export const pct = (p: number) =>
  p >= 0.9995 ? "100%" : p >= 0.995 ? `${(p * 100).toFixed(1)}%` : p >= 0.01 ? `${Math.round(p * 100)}%` : p >= 0.0001 ? `${(p * 100).toFixed(2)}%` : "<0.01%";
export const int = (n: number) => Math.round(n).toLocaleString("en-US");
export const bits = (b: number) => (Number.isFinite(b) ? b.toFixed(2) : "∞");

/** The words of a text as in Section 1.2: split at whitespace, lower-cased, punctuation stripped at both ends. */
export function wordsOf(text: string): string[] {
  const strip = (w: string) => {
    let i = 0;
    let j = w.length;
    while (i < j && PUNCT.includes(w[i])) i++;
    while (j > i && PUNCT.includes(w[j - 1])) j--;
    return w.slice(i, j);
  };
  return text
    .split(/\s+/)
    .map((t) => strip(t.toLowerCase()))
    .filter(Boolean);
}

/**
 * The heat map of Section 4.4: log p(next | current) for the lower-case letters and the space. Dark cells are likely
 * transitions. Rows can be picked (`onRow`).
 */
export function ProbMap({
  P,
  V,
  chars,
  letters,
  row,
  onRow,
  size = 300,
  label,
  id,
}: {
  P: ArrayLike<number>;
  V: number;
  chars: string;
  letters: number[];
  row?: number;
  onRow?: (a: number) => void;
  size?: number;
  label?: React.ReactNode;
  id?: string;
}) {
  const n = letters.length;
  const pad = 16;
  const cell = (size - pad) / n;
  const lo = Math.log(1e-6);
  return (
    <figure className="min-w-0" data-map={id}>
      {label && <figcaption className="mb-1 text-[13px] text-ink-2">{label}</figcaption>}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="log probability of the next character, rows: current character" className="max-w-full">
        {letters.map((a, i) => (
          <g key={a}>
            <text x={pad - 4} y={pad + (i + 0.5) * cell + 3.5} textAnchor="end" fontSize={9.5} fill={a === row ? "var(--q)" : "var(--ink-3)"} fontFamily="var(--font-mono)">
              {shown(chars[a])}
            </text>
            <text x={pad + (i + 0.5) * cell} y={pad - 5} textAnchor="middle" fontSize={9.5} fill="var(--ink-3)" fontFamily="var(--font-mono)">
              {shown(chars[a])}
            </text>
            {letters.map((b, j) => {
              const p = P[a * V + b];
              const t = Math.max(0, Math.min(1, (Math.log(p) - lo) / -lo));
              return (
                <rect
                  key={b}
                  x={pad + j * cell}
                  y={pad + i * cell}
                  width={cell + 0.3}
                  height={cell + 0.3}
                  fill={`color-mix(in srgb, var(--q) ${Math.round(t * 100)}%, var(--surface))`}
                >
                  <title>{`p(${shown(chars[b])} | ${shown(chars[a])}) = ${pct(p)}`}</title>
                </rect>
              );
            })}
            {onRow && (
              <rect
                data-row={chars[a]}
                x={0}
                y={pad + i * cell}
                width={size}
                height={cell}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onClick={() => onRow(a)}
                aria-label={`row of ${shown(chars[a])}`}
              />
            )}
          </g>
        ))}
        {row !== undefined && letters.includes(row) && (
          <rect
            x={pad - 0.5}
            y={pad + letters.indexOf(row) * cell - 0.5}
            width={n * cell + 1}
            height={cell + 1}
            fill="none"
            stroke="var(--k)"
            strokeWidth={2}
            pointerEvents="none"
          />
        )}
      </svg>
    </figure>
  );
}

/** The most likely next characters of one row, as bars. `mark` is outlined (the drawn or the actual character). */
export function RowBars({
  p,
  chars,
  k = 8,
  mark,
  counts,
  color = "var(--q)",
  compare,
}: {
  p: ArrayLike<number>;
  chars: string;
  k?: number;
  mark?: number;
  counts?: ArrayLike<number>;
  color?: string;
  /** a second distribution, drawn as a thin bar under each */
  compare?: { p: ArrayLike<number>; label: string; color: string };
}) {
  const order = Array.from(p, (v, i) => [v, i] as const)
    .sort((x, y) => y[0] - x[0])
    .slice(0, k)
    .filter(([v], j) => j === 0 || v >= 0.001)
    .map(([, i]) => i);
  if (mark !== undefined && !order.includes(mark)) order.push(mark);
  return (
    <div className="grid grid-cols-[2.2em_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 text-[13px]">
      {order.map((b) => (
        <Bar key={b} b={b} />
      ))}
    </div>
  );
  function Bar({ b }: { b: number }) {
    const on = b === mark;
    return (
      <>
        <div className={`rounded px-1 text-center font-mono ${on ? "ring-2 ring-[var(--k)]" : ""}`} data-next={chars[b]}>
          {shown(chars[b])}
        </div>
        <div className="flex flex-col gap-0.5">
          <div className="h-3 overflow-hidden rounded bg-surface-2">
            <div className="h-full rounded transition-[width] duration-300" style={{ width: `${p[b] * 100}%`, background: color }} />
          </div>
          {compare && (
            <div className="h-1.5 overflow-hidden rounded bg-surface-2" title={compare.label}>
              <div className="h-full rounded transition-[width] duration-300" style={{ width: `${compare.p[b] * 100}%`, background: compare.color }} />
            </div>
          )}
        </div>
        <div className="whitespace-nowrap text-right font-mono tabular-nums text-ink-2">
          {pct(p[b])}
          {counts && <span className="ml-1.5 text-ink-3">({int(counts[b])}×)</span>}
        </div>
      </>
    );
  }
}
