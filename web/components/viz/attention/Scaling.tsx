"use client";

import { useMemo, useState } from "react";
import { Button, Segmented, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { dot, softmax } from "@/lib/math/attention";
import { normals } from "@/lib/math/random";
import { parseBool, parseChoice, serBool, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Mini, fmt, pct } from "./shared";

/**
 * Scene 3 (Section 3.2, "Why divide by √d_h?"): one random query against 8 random keys of length d_h. Without the
 * scaling, the scores grow like √d_h and the softmax becomes one-hot; with it, the spread stays about 1.
 */

const s = (v: unknown) => String(v);
const DHS = ["8", "32", "64", "512"] as const;
type Dh = (typeof DHS)[number];
const N_KEYS = 8;

/** The variance of q·k over 2000 random pairs (the notebook uses 10 000). */
function variance(dh: number): number {
  const a = normals(2000 * dh, 101);
  const b = normals(2000 * dh, 202);
  const d = Array.from({ length: 2000 }, (_, i) => dot(a.slice(i * dh, (i + 1) * dh), b.slice(i * dh, (i + 1) * dh)));
  const m = d.reduce((x, y) => x + y, 0) / d.length;
  return d.reduce((x, y) => x + (y - m) ** 2, 0) / (d.length - 1);
}

const STEPS: Step[] = [
  {
    id: "off",
    do: (
      <>
        Switch off <b>divide by √d_h</b>.
      </>
    ),
    target: "scale",
    check: (e) => e.type === "scale" && e.on === false,
    observe: (e) => (
      <>
        The scores grew by a factor √{s(e.dh)} ≈ {s(e.root)}. The largest weight went up to {s(e.max)}.
      </>
    ),
  },
  {
    id: "big",
    do: (
      <>
        Choose <b>d_h = 512</b>.
      </>
    ),
    target: "dh",
    check: (e) => e.type === "dh" && e.dh === 512 && e.scale === false,
    observe: (e) => (
      <>
        Scores of size ±{s(e.range)}: one key takes {s(e.max)}, the others almost nothing. A softmax this close to one-hot hardly changes when the
        scores change a little, so its gradients vanish and the head stops learning.
      </>
    ),
  },
  {
    id: "on",
    do: (
      <>
        Switch <b>divide by √d_h</b> back on.
      </>
    ),
    target: "scale",
    check: (e) => e.type === "scale" && e.on === true && e.dh === 512,
    observe: (e) => (
      <>
        Every score is divided by √512 ≈ 22.6. The variance is back to about 1 and the weights spread out again: the largest is now {s(e.max)}.
      </>
    ),
  },
  {
    id: "small",
    do: (
      <>
        Now choose <b>d_h = 8</b>.
      </>
    ),
    target: "dh",
    check: (e) => e.type === "dh" && e.dh === 8 && e.scale === true,
    observe: () => (
      <>
        The same spread as with 512. With the scaling, the softmax sees scores of about the same size whatever the head size. (The character GPT of
        Notebook 2 uses d_h = 32.)
      </>
    ),
  },
];

export function Scaling() {
  const guide = useGuide("att-scale", STEPS);
  const [dhS, setDh] = useUrlState<Dh>("a3", "32", parseChoice(DHS));
  const [scale, setScale] = useUrlState("a3s", true, parseBool, serBool);
  const [seed, setSeed] = useState(7);
  const dh = Number(dhS);

  const calc = (d: number, sc: boolean, sd: number) => {
    const q = normals(d, sd);
    const ks = Array.from({ length: N_KEYS }, (_, i) => normals(d, sd * 100 + i + 1));
    const f = sc ? 1 / Math.sqrt(d) : 1;
    const scores = ks.map((k) => dot(q, k) * f);
    const w = softmax(scores);
    return { scores, w, max: Math.max(...w), range: Math.max(...scores.map(Math.abs)) };
  };
  const { scores, w, max } = calc(dh, scale, seed);
  const vars = useMemo(() => Object.fromEntries(DHS.map((d) => [d, variance(Number(d))])), []);
  const v = vars[dhS] / (scale ? dh : 1);

  const report = (type: string, d: number, sc: boolean) => {
    const r = calc(d, sc, seed);
    guide.report({ type, dh: d, scale: sc, on: sc, root: Math.sqrt(d).toFixed(1), max: pct(r.max), range: r.range.toFixed(0) });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="grid gap-6 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <GuideTarget guide={guide} id="dh" className="p-1">
              <Segmented
                label="head size d_h (length of q and k)"
                value={dhS}
                options={DHS.map((d) => ({ value: d, label: d }))}
                onChange={(d) => {
                  setDh(d);
                  report("dh", Number(d), scale);
                }}
              />
            </GuideTarget>
            <GuideTarget guide={guide} id="scale" className="px-2 py-1">
              <Toggle
                label="divide by √d_h"
                checked={scale}
                onChange={(on) => {
                  setScale(on);
                  report("scale", dh, on);
                }}
              />
            </GuideTarget>
            <div className="grid grid-cols-2 gap-3">
              <Mini label={scale ? "var(q·k / √d_h)" : "var(q·k)"} value={<span className="font-mono tabular-nums">{v.toFixed(v < 10 ? 2 : 0)}</span>} sub="over 2000 random pairs" />
              <Mini label="largest weight" value={pct(max)} tone={max > 0.9 ? "bad" : undefined} />
            </div>
            <div>
              <Button onClick={() => setSeed(seed + 1)}>Draw new q and k</Button>
            </div>
          </div>
          <div className="min-w-0">
            <div className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">one query, eight keys</div>
            <div className="grid grid-cols-[auto_4.5rem_1fr_3rem] items-center gap-x-2 gap-y-1 text-[13px]">
              <div className="text-ink-3">key</div>
              <div className="text-right text-ink-3">score</div>
              <div className="text-ink-3">weight</div>
              <div />
              {scores.map((sc, i) => (
                <Row key={i} i={i} score={sc} w={w[i]} />
              ))}
            </div>
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "the weight of one key: the softmax of the eight scores" },
            { sym: <span className="font-mono text-[11px]">var</span>, label: "how far the scores spread: q·k sums d_h products, so its variance is d_h" },
          ]}
        />
        <InTheCode
          title="the experiment of the notebook"
          source="Notebook 2 · Section 3.2, “Why divide by √d_h?” (given code)"
          code={`for dh in [8, 64, 512]:\n    q_, k_ = torch.randn(10000, dh), torch.randn(10000, dh)\n    dots = (q_ * k_).sum(-1)\n    print(f"d_h = {dh:3d}: var(q·k) = {dots.var():6.1f}, var(q·k/sqrt(d_h)) = {(dots / math.sqrt(dh)).var():.2f}")\nprint("softmax of unscaled scores:", torch.softmax(torch.randn(8) * math.sqrt(512), 0).numpy().round(3))`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            d_h = {dh}: var(q·k) = {vars[dhS].toFixed(1)}, var(q·k/sqrt(d_h)) = {(vars[dhS] / dh).toFixed(2)}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function Row({ i, score, w }: { i: number; score: number; w: number }) {
  return (
    <>
      <div className="font-mono text-ink-2">k{i + 1}</div>
      <div className="text-right font-mono tabular-nums text-ink">{fmt(score)}</div>
      <div className="h-3.5 overflow-hidden rounded bg-surface-2">
        <div className="h-full rounded transition-[width] duration-300" style={{ width: `${w * 100}%`, background: "var(--v)" }} />
      </div>
      <div className="text-right font-mono tabular-nums text-ink-2">{pct(w)}</div>
    </>
  );
}
