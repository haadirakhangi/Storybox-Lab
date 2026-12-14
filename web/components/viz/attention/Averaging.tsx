"use client";

import { Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { averagingMatrix, matmul } from "@/lib/math/attention";
import { parseBool, parseNum, serBool, useUrlState } from "@/lib/state/useUrlState";
import { Heatmap, InTheCode, PointsPlot, VALUES, WORDS, pct } from "./shared";

/**
 * Scene 1 (Section 3.1): averaging over the past is one matrix product W @ x with a lower-triangular W. Click a row:
 * its weights, and its output as the average of the points of the words up to it. Then remove the mask.
 */

const STEPS: Step[] = [
  {
    id: "small",
    do: (
      <>
        Click the row of <b>small</b> in the matrix (or the word in the picture).
      </>
    ),
    target: "matrix",
    check: (e) => e.type === "row" && e.t === 3,
    observe: (e) =>
      e.mask ? (
        <>
          Row “small” has 1/4 = 25% for Lily, found, a and small, and 0 for the words after it. Its output, the diamond, is the average of those four
          points.
        </>
      ) : (
        <>Row “small” now has 1/6 for every word. Turn “hide the future” back on to see the causal version.</>
      ),
  },
  {
    id: "first",
    do: (
      <>
        Now click the row of <b>Lily</b>, the first word.
      </>
    ),
    target: "matrix",
    check: (e) => e.type === "row" && e.t === 0,
    observe: () => <>Lily has nothing before it, so it can only average itself: weight 100%, and its output is its own point.</>,
  },
  {
    id: "mask",
    do: (
      <>
        Switch off <b>hide the future</b>.
      </>
    ),
    target: "mask",
    reveals: ["mask"],
    check: (e) => e.type === "mask" && e.on === false,
    observe: () => (
      <>
        Every row is now 1/6 everywhere, and all six outputs land on the same point. “small” now mixes in “red” and “ball”, the words that come after
        it. A language model has to predict the next word, so it must not see it: training this way would be cheating.
      </>
    ),
  },
];

export function Averaging() {
  const guide = useGuide("att-average", STEPS);
  const [row, setRow] = useUrlState("a1", 5, parseNum(0, 5));
  const [mask, setMask] = useUrlState("a1m", true, parseBool, serBool);
  const W = averagingMatrix(WORDS.length, mask);
  const outs = matmul(W, VALUES);
  const pick = (t: number) => {
    setRow(t);
    guide.report({ type: "row", t, mask });
  };
  const used = W[row].filter((w) => w > 0).length;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="grid items-start gap-5 md:grid-cols-[auto_1fr]">
          <GuideTarget guide={guide} id="matrix" className="p-1">
            <Heatmap m={W} kind="weight" row={row} onCell={(t) => pick(t)} label="W: how much each word takes from each word" />
          </GuideTarget>
          <div className="flex min-w-0 flex-col items-center">
            <PointsPlot weights={W[row]} row={row} onPick={pick} showOutputs outputs={outs} />
            <div className="mt-1 text-center text-[13.5px] text-ink-2">
              output of <b className="text-ink">{WORDS[row]}</b> = average of {used === 1 ? "itself" : `${used} points`}, {pct(W[row][0])} each
            </div>
          </div>
        </div>
        {guide.visible("mask") && (
          <div className="mt-4">
            <GuideTarget guide={guide} id="mask" className="px-2 py-1">
              <Toggle
                label="hide the future"
                checked={mask}
                onChange={(on) => {
                  setMask(on);
                  guide.report({ type: "mask", on });
                }}
              />
            </GuideTarget>
          </div>
        )}
        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "one word’s vector x_t (2 numbers, so it is a point)" },
            { sym: Sym.box("var(--predict)"), label: "the output of the chosen row: the average" },
            { sym: Sym.box("var(--ink-3)"), label: "outputs of the other rows" },
            { sym: Sym.box("repeating-linear-gradient(135deg, var(--surface-2) 0 3px, var(--grid) 3px 5px)", "var(--axis)"), label: "a later word: weight 0" },
          ]}
        />
        <InTheCode
          title="the loop that W @ x replaces"
          source="Notebook 2 · Section 3.1 (given code)"
          code={`for b_ in range(B):\n    for t in range(T):\n        xbow_loop[b_, t] = x[b_, :t + 1].mean(dim=0)   # the average of positions 0 … t\n\n# your task: a (T, T) matrix W with W @ x == xbow_loop, built with torch.tril and softmax`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            W[{row}] = [{W[row].map((w) => (w === 0 ? "0" : w.toFixed(3))).join(", ")}]
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
