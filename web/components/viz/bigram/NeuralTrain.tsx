"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Segmented } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { NeuralBigram, cumulative } from "@/lib/math/bigram";
import { mulberry32 } from "@/lib/math/random";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Loading, Mini, ProbMap, RowBars, pct, shown, useCorpus, type Corpus } from "./shared";

/**
 * Scene 3 of the gradient-descent page (Section 6.2): the neural bigram, a V x V matrix of logits starting at zero,
 * trained in the browser with Adam on random mini-batches of the 16 million training pairs, exactly the loop of the
 * notebook. Its validation loss ends at the counting model, and its softmax rows reproduce the counted rows.
 */

const s = (v: unknown) => String(v);
const LRS = ["0.01", "0.1", "1"] as const;
const BATCHES = ["64", "8192"] as const;
type Lr = (typeof LRS)[number];
type Batch = (typeof BATCHES)[number];
const STEPS_MAX = 2000;
const MILESTONES = [100, 200, 500, 1000, 2000];

type Run = { nb: NeuralBigram; rand: () => number; train: { x: number; y: number }[]; val: { x: number; y: number }[] };

function newRun(c: Corpus, lr: number): Run {
  const nb = new NeuralBigram(c.V, lr);
  return { nb, rand: mulberry32(7), train: [], val: [{ x: 1, y: nb.bits(c.M) }] };
}

const STEPS: Step[] = [
  {
    id: "train",
    do: (
      <>
        Press <b>Train</b> and wait for step 500.
      </>
    ),
    target: "train",
    check: (e) => e.type === "progress" && e.lr === "0.1" && e.batch === "8192" && (e.step as number) >= 500,
    observe: (e) => (
      <>
        At step 0 every logit is 0: every character equally likely, {s(e.v0)} bits. After {s(e.step)} steps the validation loss is {s(e.val)} bits, the counting
        model has {s(e.count)}.
      </>
    ),
  },
  {
    id: "q",
    do: (
      <>
        Click the row of <b>q</b> in the learned map.
      </>
    ),
    target: "learned",
    check: (e) => e.type === "row" && e.c === "q" && (e.step as number) >= 100,
    observe: (e) => (
      <>
        Learned p(u | q) = {s(e.learned)}. In the training text “u” follows “q” {s(e.nu)} times out of {s(e.nq)}; the counted table shows {s(e.counted)} only
        because α = 1 smoothing lends a little to every other character. Nobody told the network to count: minimising the cross-entropy drives every row of W towards the observed frequencies.
      </>
    ),
  },
  {
    id: "slow",
    do: (
      <>
        Set the learning rate to <b>0.01</b> and train to step 500.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "progress" && e.lr === "0.01" && (e.step as number) >= 500,
    observe: (e) => (
      <>
        {s(e.val)} bits at step 500{e.ref ? <> (with 0.1: {s(e.ref)})</> : null}. The steps are 10× smaller, so the long way down from {s(e.v0)} bits takes many more of
        them.
      </>
    ),
  },
  {
    id: "fast",
    do: (
      <>
        Now <b>1</b>, and train to step 500.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "progress" && e.lr === "1" && (e.step as number) >= 500,
    observe: (e) => (
      <>
        Fast at first, then stuck at {s(e.val)} bits with a noisy curve: each step is so large that it jumps over the bottom, like η = 0.9 on the parabola. Training
        schedules lower the learning rate towards the end for this reason (Notebook 4).
      </>
    ),
  },
];

export function NeuralTrain() {
  const corpus = useCorpus();
  if (!corpus || corpus === "missing") return <Loading corpus={corpus} />;
  return <Trainer ready={corpus} />;
}

function Trainer({ ready }: { ready: Corpus }) {
  const guide = useGuide("gd-train", STEPS);
  const [lr, setLr] = useUrlState<Lr>("g3", "0.1", parseChoice(LRS));
  const [batch, setBatch] = useUrlState<Batch>("g3b", "8192", parseChoice(BATCHES));
  const [rowA, setRowA] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [, setTick] = useState(0);
  const [r, setRun] = useState<Run>(() => newRun(ready, Number(lr)));
  const [cum] = useState(() => cumulative(ready.N));
  const at500 = useRef<Record<string, string>>({});

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const frame = () => {
      const t0 = performance.now();
      const B = Number(batch);
      while (performance.now() - t0 < 14 && r.nb.steps < STEPS_MAX) {
        const loss = r.nb.stepBatch(cum, B, r.rand);
        const st = r.nb.steps;
        if (st % 4 === 0 || st < 40) r.train.push({ x: st, y: loss });
        if (st <= 20 || (st < 100 && st % 5 === 0) || st % 20 === 0 || MILESTONES.includes(st)) r.val.push({ x: st, y: r.nb.bits(ready.M) });
        if (MILESTONES.includes(st)) {
          const v = r.val[r.val.length - 1].y.toFixed(3);
          if (st === 500 && !at500.current[`${lr}-${batch}`]) at500.current[`${lr}-${batch}`] = v;
          guide.report({
            type: "progress",
            lr,
            batch,
            step: st,
            val: v,
            v0: r.val[0].y.toFixed(2),
            count: ready.d.ref.bpc_bigram.toFixed(3),
            ref: lr !== "0.1" ? at500.current[`0.1-${batch}`] : undefined,
          });
        }
      }
      setTick((x) => x + 1);
      if (r.nb.steps >= STEPS_MAX) setRunning(false);
      else raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, r]);

  const { V, chars, letters } = ready;
  const learned = r.nb.probs();
  const a = rowA ?? ready.idx("q");

  const reset = (nlr: Lr) => {
    setRun(newRun(ready, Number(nlr)));
    setRunning(false);
  };
  const pick = (row: number) => {
    setRowA(row);
    guide.report({
      type: "row",
      c: chars[row],
      step: r.nb.steps,
      learned: pct(learned[row * V + ready.idx("u")]),
      counted: pct(ready.P[row * V + ready.idx("u")]),
      nu: Math.round(ready.N[row * V + ready.idx("u")]).toLocaleString("en-US"),
      nq: Math.round(ready.N.subarray(row * V, (row + 1) * V).reduce((x, y) => x + y, 0)).toLocaleString("en-US"),
    });
  };
  const lastVal = r.val[r.val.length - 1].y;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-4">
          <GuideTarget guide={guide} id="lr" className="p-1">
            <Segmented
              label="learning rate (Adam)"
              value={lr}
              options={LRS.map((v) => ({ value: v, label: v }))}
              onChange={(v) => {
                setLr(v);
                reset(v);
              }}
            />
          </GuideTarget>
          <div className="p-1">
            <Segmented
              label="pairs per mini-batch"
              value={batch}
              options={BATCHES.map((v) => ({ value: v, label: Number(v).toLocaleString("en-US") }))}
              onChange={(v) => {
                setBatch(v);
                reset(lr);
              }}
            />
          </div>
          <div className="flex gap-2 p-1">
            <GuideTarget guide={guide} id="train">
              <Button variant="primary" onClick={() => setRunning(!running)} disabled={r.nb.steps >= STEPS_MAX}>
                {running ? "Pause" : r.nb.steps ? "Continue" : "Train"}
              </Button>
            </GuideTarget>
            <Button onClick={() => reset(lr)}>Reset</Button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Mini label="step" value={`${r.nb.steps} / ${STEPS_MAX}`} sub={`${Number(batch).toLocaleString("en-US")} random pairs each`} />
          <Mini label="validation, neural" value={`${lastVal.toFixed(3)} bits`} />
          <Mini label="validation, counting (α = 1)" value={`${ready.d.ref.bpc_bigram.toFixed(3)} bits`} />
          <Mini label="difference" value={`${(lastVal - ready.d.ref.bpc_bigram >= 0 ? "+" : "") + (lastVal - ready.d.ref.bpc_bigram).toFixed(3)}`} tone={Math.abs(lastVal - ready.d.ref.bpc_bigram) < 0.01 ? "good" : undefined} />
        </div>
        <div className="mt-4">
          <LineChart
            height={260}
            xLog
            xTicks={3}
            xDomain={[1, STEPS_MAX]}
            yDomain={[3.2, 6.6]}
            xLabel="step (logarithmic)"
            yLabel="bits per character"
            xFormat={(v) => String(Math.round(v))}
            yFormat={(v) => v.toFixed(1)}
            hline={{ y: ready.d.ref.bpc_bigram, label: "counting bigram (validation)" }}
            series={[
              { id: "train", label: "training loss (one mini-batch)", color: "var(--k)", width: 1.2, opacity: 0.6, points: r.train },
              { id: "val", label: "validation", color: "var(--q)", points: r.val },
            ]}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-start gap-5">
          <ProbMap P={ready.P} V={V} chars={chars} letters={letters} row={a} onRow={pick} size={250} label="counted (Section 4.4)" id="counted" />
          <GuideTarget guide={guide} id="learned" className="p-1">
            <ProbMap P={learned} V={V} chars={chars} letters={letters} row={a} onRow={pick} size={250} label={`learned: softmax of the rows of W, step ${r.nb.steps}`} id="learned" />
          </GuideTarget>
          <div className="min-w-[220px] flex-1">
            <div className="mb-2 text-[13px] text-ink-2">
              After <span className="rounded bg-surface-2 px-1 font-mono text-ink">{shown(chars[a])}</span>: learned (thick) and counted (thin)
            </div>
            <RowBars p={learned.subarray(a * V, (a + 1) * V)} chars={chars} k={6} compare={{ p: ready.P.subarray(a * V, (a + 1) * V), label: "counted", color: "var(--axis)" }} />
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "dark: likely next character; both maps use the same colour scale" },
            { sym: Sym.box("transparent", "var(--k)"), label: "the chosen row (click a row in either map)" },
          ]}
        />
        <InTheCode
          title="counted against learned"
          source="Notebook 1 · Section 6.2 (given code)"
          code={`P_neural = torch.softmax(W.detach(), dim=1).cpu()\nfor ax, M_, title in [(axes[0], P, "counted"), (axes[1], P_neural, "learned")]:\n    ax.imshow(M_[letters][:, letters].log(), cmap="Blues")`}
        >
          <div className="text-[12.5px] text-ink-2">
            The page trains the same model with the same optimiser (Adam, learning rate {lr}, {Number(batch).toLocaleString("en-US")} random pairs per step) in your
            browser, on the 16 million pairs of the training stories.
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
