"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { multiHead } from "@/lib/math/attention";
import { matrix } from "@/lib/math/random";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { Heatmap, InTheCode, Mini, WORDS } from "./shared";

/**
 * Scene 5 (Sections 3.3–3.4): H heads, each on its own d_h = C/H columns of W_Q, W_K, W_V (C = 16, as in the
 * notebook's example). One attention map per head, the shapes of the batched version, and the parameter count.
 */

const s = (v: unknown) => String(v);
const C = 16;
const T = WORDS.length;
const HS = ["1", "2", "4", "8"] as const;
type Hs = (typeof HS)[number];
const COLORS = ["var(--q)", "var(--k)", "var(--v)", "var(--predict)", "#c2410c", "#0e7490", "#a21caf", "#65a30d"];

// the notebook's example: x16 = randn(B, 6, 16), W = randn(16, 16) / 4 (here W_Q, W_K a little larger, for clearer maps)
const X = matrix(T, C, 11);
const WQ = matrix(C, C, 12, 0.5);
const WK = matrix(C, C, 13, 0.5);
const WV = matrix(C, C, 14, 0.25);
const WO = matrix(C, C, 15, 0.25);

const STEPS: Step[] = [
  {
    id: "four",
    do: (
      <>
        Choose <b>4 heads</b>.
      </>
    ),
    target: "heads",
    check: (e) => e.type === "H" && e.H === 4,
    observe: () => (
      <>
        Four heads with d_h = 4 each. Same words, same x, but each head reads only its own 4 columns of W_Q, W_K and W_V, so each draws its own map.
      </>
    ),
  },
  {
    id: "map",
    do: <>Click one of the four small maps.</>,
    target: "maps",
    check: (e) => e.type === "head" && e.H === 4,
    observe: (e) => (
      <>
        Head {s(e.h)} uses columns {s(e.a)}–{s(e.b)} only. Its scores are dot products of 4 numbers, divided by √4 = 2. Its output is 4 numbers per
        word; the four outputs are put side by side again (16 numbers) and mixed by W_O.
      </>
    ),
  },
  {
    id: "eight",
    do: (
      <>
        Choose <b>8 heads</b>.
      </>
    ),
    target: "heads",
    check: (e) => e.type === "H" && e.H === 8,
    observe: () => (
      <>
        Eight heads of 2 columns each. W_Q, W_K, W_V and W_O did not change size: still 4 × 16 × 16 = 1,024 numbers. More heads cut the same columns
        into narrower pieces; they add no parameters.
      </>
    ),
  },
];

export function MultiHead() {
  const guide = useGuide("att-heads", STEPS);
  const [hs, setHs] = useUrlState<Hs>("a5", "1", parseChoice(HS));
  const [sel, setSel] = useState(0);
  const H = Number(hs);
  const dh = C / H;
  const { att } = multiHead(X, WQ, WK, WV, WO, H);
  const head = Math.min(sel, H - 1);

  const shapes: [string, string][] = [
    ["project: q, k, v", `(1, ${T}, ${C})`],
    ["split the channels into heads", `(1, ${T}, ${H}, ${dh})`],
    ["heads as a batch dimension", `(1, ${H}, ${T}, ${dh})`],
    ["scores of every head", `(1, ${H}, ${T}, ${T})`],
    ["mask, softmax, weighted sum of the values", `(1, ${H}, ${T}, ${dh})`],
    ["heads side by side again", `(1, ${T}, ${C})`],
    ["mix the heads with W_O", `(1, ${T}, ${C})`],
  ];

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <GuideTarget guide={guide} id="heads" className="p-1">
          <Segmented
            label="number of heads H"
            value={hs}
            options={HS.map((h) => ({ value: h, label: h === "1" ? "1 head" : `${h} heads` }))}
            onChange={(h) => {
              setHs(h);
              guide.report({ type: "H", H: Number(h) });
            }}
          />
        </GuideTarget>

        <div className="mt-4">
          <div className="mb-1 text-[13px] text-ink-2">
            the {C} columns of W_Q, W_K and W_V: head h uses columns h·d_h … (h+1)·d_h − 1, with d_h = {C} / {H} = <b className="text-ink">{dh}</b>
          </div>
          <div className="grid max-w-[520px] grid-cols-16 gap-[2px]" aria-label="columns per head">
            {Array.from({ length: C }, (_, c) => {
              const h = Math.floor(c / dh);
              return (
                <div
                  key={c}
                  className="flex h-7 items-center justify-center rounded-sm font-mono text-[10.5px]"
                  style={{
                    background: `color-mix(in srgb, ${COLORS[h]} ${h === head ? 75 : 30}%, var(--surface))`,
                    color: h === head ? "white" : "var(--ink-2)",
                  }}
                >
                  {c}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-5">
          <GuideTarget guide={guide} id="maps" block className="p-1">
            <div className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">one map per head (click one)</div>
            <div className="flex flex-wrap gap-3">
              {att.map((a, h) => (
                <button
                  key={`${H}-${h}`}
                  type="button"
                  data-head={h}
                  onClick={() => {
                    setSel(h);
                    guide.report({ type: "head", H, h, a: h * dh, b: (h + 1) * dh - 1 });
                  }}
                  className="sb-focus rounded-lg border p-1.5 text-left"
                  style={{ borderColor: h === head ? COLORS[h] : "var(--line)", borderWidth: h === head ? 2 : 1 }}
                  aria-label={`head ${h}, columns ${h * dh} to ${(h + 1) * dh - 1}`}
                >
                  <MiniMap a={a} />
                  <div className="mt-1 text-[11.5px]" style={{ color: COLORS[h] }}>
                    head {h} · cols {h * dh}–{(h + 1) * dh - 1}
                  </div>
                </button>
              ))}
            </div>
          </GuideTarget>
        </div>

        <div className="mt-5 grid items-start gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
          <Heatmap m={att[head]} kind="weight" label={`head ${head}, with the words`} size={40} />
          <div className="grid content-start gap-3">
            <Mini label="W_Q, W_K, W_V, W_O together" value={<span className="tabular-nums">4 × {C} × {C} = 1,024</span>} sub={`numbers, for any H (the char GPT, C = 256: 262,144)`} />
            <Mini label="one head’s columns of W_Q, W_K, W_V" value={<span className="tabular-nums">3 × {C} × {dh} = {3 * C * dh}</span>} sub={`× ${H} head${H > 1 ? "s" : ""} = ${3 * C * C}`} />
          </div>
        </div>

        <div className="mt-5 min-w-0 max-w-[560px]">
          <div className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">all heads at once (Section 3.4)</div>
          <table className="w-full text-[13px]">
            <tbody>
              {shapes.map(([step, shape]) => (
                <tr key={step} className="border-t border-line">
                  <td className="py-1 pr-3 text-ink-2">{step}</td>
                  <td className="whitespace-nowrap py-1 text-right font-mono tabular-nums text-ink">{shape}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ReadKey
          items={[
            { sym: Sym.box(`color-mix(in srgb, ${COLORS[0]} 60%, var(--surface))`), label: "the columns (and the map) of one head" },
            { sym: Sym.box("color-mix(in srgb, var(--v) 70%, var(--surface))"), label: "a large weight; rows look back, as before" },
          ]}
        />
        <InTheCode
          title="the heads as a batch dimension"
          source="notebooks/char_gpt_model.py · CausalSelfAttention.forward"
          code={`B, T, C = x.shape\nH, dh = self.n_heads, C // self.n_heads\nq, k, v = self.qkv(x).split(C, dim=2)                                  # 3 × (B, T, C)\nq = q.view(B, T, H, dh).transpose(1, 2)                                # (B, H, T, d_h)\n...\ny = y.transpose(1, 2).reshape(B, T, C)                                 # the heads side by side\nreturn self.proj(y)`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            H = {H}, dh = {dh}: q.view(1, {T}, {H}, {dh}).transpose(1, 2) → (1, {H}, {T}, {dh})
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function MiniMap({ a }: { a: number[][] }) {
  const n = a.length;
  const c = 13;
  return (
    <svg width={n * c} height={n * c} aria-hidden>
      {a.map((r, t) =>
        r.map((w, j) => (
          <rect
            key={`${t}-${j}`}
            x={j * c + 1}
            y={t * c + 1}
            width={c - 2}
            height={c - 2}
            rx={2}
            fill={j > t ? "var(--surface-2)" : `color-mix(in srgb, var(--v) ${Math.round(w * 85)}%, var(--surface))`}
          />
        )),
      )}
    </svg>
  );
}
