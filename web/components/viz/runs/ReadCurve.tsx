"use client";

import { useState } from "react";
import { GuidedLayout, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { fmtTokens } from "@/lib/runs";
import { useRuns } from "./RunsData";

/**
 * Scene 1 of the runs page: how to read a training curve, on the baseline run. Three guided hovers: the start, the
 * end, the middle.
 */

const s = (v: unknown) => String(v);

const STEPS: Step[] = [
  {
    id: "start",
    do: <>Point at the left end of the curve (or tap it): the start of training.</>,
    target: "chart",
    check: (e) => e.type === "hover" && (e.frac as number) <= 0.12,
    observe: (e) => (
      <>
        After {s(e.tok)} training tokens the model needs {s(e.bpb)} bits per byte of new text. It has barely started learning.
      </>
    ),
  },
  {
    id: "end",
    do: <>Now point at the right end: the end of training.</>,
    target: "chart",
    check: (e) => e.type === "hover" && (e.frac as number) >= 0.9,
    observe: (e) => (
      <>
        After all {s(e.tok)} tokens it is down to {s(e.bpb)}. Lower is better: fewer bits per byte means the model predicts new text better. This end value is
        what runs are compared by.
      </>
    ),
  },
  {
    id: "middle",
    do: <>Finally, point at the middle of the curve.</>,
    target: "chart",
    check: (e) => e.type === "hover" && (e.frac as number) >= 0.4 && (e.frac as number) <= 0.6,
    observe: (e) => (
      <>
        Halfway it was at {s(e.bpb)}: the whole second half of training gained only {s(e.gain)} more. Most of the learning happens early, so differences
        between runs at the end are often small, and you need to know how small is still meaningful.
      </>
    ),
  },
];

export function ReadCurve() {
  const { status, runs } = useRuns();
  const guide = useGuide("runs-read", STEPS);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const base = runs.baseline;
  if (status !== "ready" || !base)
    return <div className="not-prose rounded-2xl border border-dashed border-line px-5 py-10 text-center text-ink-3">The runs are not loaded yet (see the note at the top of the page).</div>;

  const toks = base.val.tokens;
  const bpb = base.val.bpb;
  const xMax = toks[toks.length - 1];
  const final = bpb[bpb.length - 1];

  const onHover = (x: number | null) => {
    setHoverX(x);
    if (x === null) return;
    let i = 0;
    for (let j = 0; j < toks.length; j++) if (Math.abs(toks[j] - x) < Math.abs(toks[i] - x)) i = j;
    guide.report({ type: "hover", frac: toks[i] / xMax, tok: fmtTokens(toks[i]), bpb: bpb[i].toFixed(3), gain: (bpb[i] - final).toFixed(3) });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className={`rounded-lg ${guide.isTarget("chart") ? "guide-ring" : ""}`}>
          <LineChart
            title="The baseline run: validation bits per byte during training"
            series={[{ id: "b", label: "baseline", color: "var(--q)", width: 2.6, mode: "line+markers", points: toks.map((x, i) => ({ x, y: bpb[i] })) }]}
            height={300}
            xLabel="training tokens seen so far"
            yLabel="bits per byte"
            xDomain={[0, xMax]}
            xFormat={fmtTokens}
            yFormat={(y) => y.toFixed(2)}
            hoverX={hoverX}
            onHoverX={onHover}
            caption="Each dot is one evaluation on the validation stories, which the model never trains on."
          />
        </div>
        <ReadKey
          items={[
            { sym: <span className="font-mono text-[11px]">→</span>, label: "time in training, counted in tokens the model has read" },
            { sym: <span className="font-mono text-[11px]">↓</span>, label: "lower = better predictions on new text" },
            { sym: Sym.arrow("var(--q)"), label: "one run, from random weights to the end" },
          ]}
        />
      </div>
    </GuidedLayout>
  );
}
