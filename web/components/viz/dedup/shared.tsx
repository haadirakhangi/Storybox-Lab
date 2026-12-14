"use client";

import { useSyncExternalStore } from "react";
import { CodeStrip } from "@/components/ui/CodeStrip";
import { Slider } from "@/components/ui/controls";
import { GuideTarget, type Guide } from "@/components/ui/Guide";
import { canonical } from "@/lib/math/dedup";

/** The story of the notebook (Section 6.2) and its five variants (the cell "The story against five other texts"). */
export const STORY =
  "Once upon a time, there was a little dog named Max. Max loved to run in the park with his friend Sue. " +
  "One day, they found a big red ball under a tree. They played with the ball until the sun went down. " +
  "Then Max and Sue walked home, tired and happy.";
const OTHER =
  "Lily had a small garden behind her house. Every morning she gave water to the flowers and talked to " +
  "the bees. When the first tomato turned red, she picked it and shared it with her brother.";

export const VARIANTS = [
  { id: "same", label: "The same text", text: STORY },
  { id: "case", label: "Capitals, no commas", text: STORY.toUpperCase().replace(/,/g, "") },
  { id: "sentence", label: "A sentence added", text: STORY + " They slept all night long." },
  { id: "name", label: "One name changed", text: STORY.replace(/Max/g, "Rex") },
  { id: "other", label: "Another story", text: OTHER },
] as const;
export type VariantId = (typeof VARIANTS)[number]["id"];
export const VARIANT_IDS = VARIANTS.map((v) => v.id) as unknown as readonly VariantId[];
export const variantText = (id: VariantId) => VARIANTS.find((v) => v.id === id)!.text;
export const variantLabel = (id: VariantId) => VARIANTS.find((v) => v.id === id)!.label;

/** Buttons that pick which copy is compared with the original story. */
export function CopyPicker({
  value,
  onChange,
  guide,
  target = "copies",
  only,
}: {
  value: string;
  onChange: (v: VariantId) => void;
  guide: Guide;
  target?: string;
  only?: VariantId[];
}) {
  const list = only ? VARIANTS.filter((v) => only.includes(v.id)) : VARIANTS;
  return (
    <GuideTarget guide={guide} id={target} className="p-1">
      <div className="mb-1 text-[12.5px] font-medium uppercase tracking-wide text-ink-3">Compare the story with</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="the copy to compare">
        {list.map((v) => (
          <button
            key={v.id}
            data-variant={v.id}
            aria-pressed={value === v.id}
            onClick={() => onChange(v.id)}
            className={`sb-focus rounded-md border px-2.5 py-1 text-[13.5px] transition-colors ${
              value === v.id ? "border-[var(--k)] bg-[var(--k-soft)] font-medium text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>
    </GuideTarget>
  );
}

/** "In the code": the lines of storybox/dedup.py, collapsed, with the widget's current values underneath. */
export function InTheCode({ title, source, code, children }: { title: string; source: string; code: string; children?: React.ReactNode }) {
  return (
    <details className="mt-4 rounded-xl border border-line">
      <summary className="sb-focus cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium text-ink">In the code: {title}</summary>
      <div className="p-3">
        <CodeStrip source={source} code={code}>
          {children}
        </CodeStrip>
      </div>
    </details>
  );
}

/** Two small tiles side by side. */
export function Mini({ label, value, sub, tone }: { label: React.ReactNode; value: React.ReactNode; sub?: React.ReactNode; tone?: "good" | "bad" }) {
  const color = tone === "good" ? "var(--good-mark)" : tone === "bad" ? "var(--critical)" : undefined;
  return (
    <div className="rounded-lg border border-line px-3 py-2" style={color ? { borderColor: `color-mix(in srgb, ${color} 50%, transparent)` } : undefined}>
      <div className="text-[12px] text-ink-3">{label}</div>
      <div className="text-[17px] font-semibold text-ink" style={color ? { color } : undefined}>
        {value}
      </div>
      {sub && <div className="text-[12.5px] text-ink-2">{sub}</div>}
    </div>
  );
}

// --- word diff (for "how many words changed" and the pair viewer) -----------------------------------------------------

export type DiffOp = { word: string; kind: "same" | "del" | "ins" };

/** A word-level diff (longest common subsequence) of two texts, split on whitespace. */
export function wordDiff(a: string, b: string): DiffOp[] {
  const x = a.split(/\s+/).filter(Boolean);
  const y = b.split(/\s+/).filter(Boolean);
  const n = x.length;
  const m = y.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) {
      out.push({ word: x[i], kind: "same" });
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) out.push({ word: x[i++], kind: "del" });
    else out.push({ word: y[j++], kind: "ins" });
  }
  while (i < n) out.push({ word: x[i++], kind: "del" });
  while (j < m) out.push({ word: y[j++], kind: "ins" });
  return out;
}

/** How many words of the canonical copy differ from the canonical original. */
export function wordsChanged(a: string, b: string): number {
  return wordDiff(canonical(a), canonical(b)).filter((d) => d.kind === "ins").length;
}

// --- bands and rows, shared by scenes 4 and 5 -------------------------------------------------------------------------

type BR = { b: number; r: number };
const BR_KEY = "sbl:dedup-br";
let br: BR = { b: 16, r: 8 };
let loaded = false;
const listeners = new Set<() => void>();
const SERVER: BR = { b: 16, r: 8 };

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const s = JSON.parse(localStorage.getItem(BR_KEY) ?? "null");
    if (s && s.b >= 1 && s.r >= 1 && s.b * s.r <= 128) br = { b: s.b, r: s.r };
  } catch {
    /* ignore */
  }
}

export function setBandsRows(next: BR) {
  br = next;
  try {
    localStorage.setItem(BR_KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  listeners.forEach((f) => f());
}

/** The number of bands and rows, the same in both scenes that use them (and kept between visits). */
export function useBandsRows(): BR {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => {
      load();
      return br;
    },
    () => SERVER,
  );
}

/** The notebook's four example settings (all miss its targets) and its own choice, 16 × 8. */
export const PRESETS: BR[] = [
  { b: 64, r: 2 },
  { b: 32, r: 4 },
  { b: 16, r: 8 },
  { b: 8, r: 16 },
  { b: 4, r: 32 },
];

/** Presets and two sliders; b·r never exceeds the 128 entries of a signature. */
export function BandsRowsControls({ guide, onChange, presets = PRESETS }: { guide: Guide; onChange: (next: BR) => void; presets?: BR[] }) {
  const { b, r } = useBandsRows();
  const set = (next: BR) => {
    setBandsRows(next);
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
      <GuideTarget guide={guide} id="presets" className="p-1">
        <div className="mb-1 text-[12.5px] font-medium uppercase tracking-wide text-ink-3">bands × rows</div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="presets for bands and rows">
          {presets.map((p) => (
            <button
              key={`${p.b}x${p.r}`}
              data-preset={`${p.b}x${p.r}`}
              aria-pressed={b === p.b && r === p.r}
              onClick={() => set(p)}
              className={`sb-focus rounded-md border px-2.5 py-1 font-mono text-[13px] tabular-nums transition-colors ${
                b === p.b && r === p.r ? "border-accent bg-[var(--q-soft)] font-semibold text-ink" : "border-line bg-surface text-ink-2 hover:bg-surface-2"
              }`}
            >
              {p.b} × {p.r}
              {p.b === 16 && p.r === 8 ? <span className="ml-1 font-sans text-[11px] text-ink-3">notebook</span> : null}
            </button>
          ))}
        </div>
      </GuideTarget>
      <GuideTarget guide={guide} id="sliders" className="p-1">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <div className="w-48">
          <Slider label="bands b" value={b} min={1} max={64} onChange={(v) => set({ b: v, r: Math.min(r, Math.floor(128 / v)) })} />
        </div>
        <div className="w-48">
          <Slider label="rows per band r" value={r} min={1} max={32} onChange={(v) => set({ r: v, b: Math.min(b, Math.floor(128 / v)) })} />
        </div>
        <div className="self-center text-[12.5px] text-ink-3">
          uses {b * r} of the 128 signature entries
        </div>
        </div>
      </GuideTarget>
    </div>
  );
}
