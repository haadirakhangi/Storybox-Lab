"use client";

import { useEffect, useRef } from "react";
import type { Analysis } from "./model";
import { loadingText, useCharGPT } from "./model";

/** Shared pieces of the trained-heads page: the text as character boxes, a canvas attention map, a status line. */

export const NOTEBOOK_SENTENCE = "Tom and Sue went to the park. Tom saw a dog.";
export const pct = (w: number) => (w >= 0.995 ? "100%" : w < 0.005 ? "0%" : `${Math.round(w * 100)}%`);
export const shown = (c: string) => (c === " " ? "␣" : c === "\n" ? "↵" : c);

export function ModelStatus({ busy }: { busy?: boolean }) {
  const { status, error } = useCharGPT();
  const t = loadingText(status, error);
  if (!t && !busy) return null;
  return (
    <p className="text-[13px] text-ink-3" role="status">
      {t || "computing …"}
    </p>
  );
}

/**
 * The characters of a text as boxes. `weights` (one per earlier position, from the chosen head) shade the boxes the
 * query looks at; `bits` draws below every character how many bits the model needed for it.
 */
export function CharStrip({
  text,
  query,
  weights,
  bits,
  marks,
  onPick,
}: {
  text: string;
  query?: number;
  weights?: ArrayLike<number>;
  bits?: number[];
  marks?: Set<number>;
  onPick?: (t: number) => void;
}) {
  const maxBits = 12;
  return (
    <div className="flex flex-wrap gap-y-2 font-mono text-[15px]" aria-label="the text, one box per character">
      {[...text].map((c, t) => {
        const w = weights && query !== undefined && t <= query ? weights[t] : 0;
        const b = bits && t > 0 ? bits[t - 1] : undefined;
        return (
          <button
            key={t}
            type="button"
            data-char={t}
            onClick={() => onPick?.(t)}
            disabled={!onPick}
            title={`${shown(c)} (position ${t})${w ? ` · weight ${pct(w)}` : ""}${b !== undefined ? ` · ${b.toFixed(1)} bits` : ""}`}
            className="sb-focus flex w-[1.35em] flex-col items-center rounded-sm disabled:cursor-default"
            style={{ cursor: onPick ? "pointer" : "default" }}
          >
            <span
              className="flex h-[1.7em] w-full items-center justify-center rounded-sm"
              style={{
                background: w > 0.004 ? `color-mix(in srgb, var(--v) ${Math.round(Math.sqrt(w) * 90)}%, var(--surface))` : "transparent",
                outline: t === query ? "2px solid var(--q)" : undefined,
                color: c === " " ? "var(--ink-3)" : "var(--ink)",
                textDecoration: marks?.has(t) ? "underline" : undefined,
                textDecorationColor: "var(--k)",
                textDecorationThickness: 2,
                textUnderlineOffset: 3,
              }}
            >
              {shown(c)}
            </span>
            {bits && (
              <span className="mt-0.5 flex h-6 w-[70%] items-end" aria-hidden>
                <span
                  className="w-full rounded-t-sm"
                  style={{ height: b === undefined ? 0 : `${Math.min(1, b / maxBits) * 100}%`, background: b !== undefined && b > maxBits ? "var(--critical)" : "var(--k)", opacity: 0.8 }}
                />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** "#00b894" → [0, 184, 148] (the theme colours are hex). */
function rgb(hex: string, fallback: number[]): number[] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** One head's T × T map on a canvas (rows look back). `row` is outlined. */
export function MapCanvas({ a, layer, head, size, row, onRow }: { a: Analysis; layer: number; head: number; size: number; row?: number; onRow?: (t: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const T = a.text.length;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d")!;
    const css = getComputedStyle(document.documentElement);
    const v = rgb(css.getPropertyValue("--v"), [0, 184, 148]);
    const bg = rgb(css.getPropertyValue("--surface"), [255, 255, 255]);
    const grid = rgb(css.getPropertyValue("--surface-2"), [238, 238, 238]);
    const img = g.createImageData(T, T);
    const A = a.att[layer];
    for (let t = 0; t < T; t++) {
      for (let s = 0; s < T; s++) {
        const k = (t * T + s) * 4;
        const al = s > t ? 0 : Math.sqrt(A[head * T * T + t * T + s]);
        const base = s > t ? grid : bg;
        for (let c = 0; c < 3; c++) img.data[k + c] = Math.round(base[c] + (v[c] - base[c]) * al);
        img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, [a, layer, head, T]);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <canvas
        ref={ref}
        width={T}
        height={T}
        style={{ width: size, height: size, imageRendering: "pixelated", cursor: onRow ? "crosshair" : "default" }}
        onClick={
          onRow
            ? (e) => {
                const r = (e.target as HTMLCanvasElement).getBoundingClientRect();
                onRow(Math.min(T - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * T))));
              }
            : undefined
        }
        aria-hidden
      />
      {row !== undefined && (
        <div className="pointer-events-none absolute left-0 right-0 border-y border-[var(--q)]" style={{ top: (row / T) * size, height: Math.max(2, size / T) }} />
      )}
    </div>
  );
}
