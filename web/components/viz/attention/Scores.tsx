"use client";

import { useState } from "react";
import { Button, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { softmax } from "@/lib/math/attention";
import { Heatmap, InTheCode, Mini, SCORES, WORDS, fmt, pct } from "./shared";

/**
 * Scene 2 (Section 3.2): the scores of one head, masked, and the weights as the softmax of each row. Pick a cell and
 * change its score: only its row changes; masked cells cannot be changed; a large score makes the row one-hot.
 */

const s = (v: unknown) => String(v);
const key = (t: number, j: number) => `${t}-${j}`;

const STEPS: Step[] = [
  {
    id: "pick",
    do: (
      <>
        In the <b>scores</b>, click the cell where <b>ball</b> looks at <b>small</b>.
      </>
    ),
    target: "scores",
    check: (e) => e.type === "cell" && e.t === 5 && e.s === 3,
    observe: (e) => (
      <>
        Score {s(e.score)}, weight {s(e.w)}. Each row of weights is the softmax of the scores in that row, so it adds up to 100%.
      </>
    ),
  },
  {
    id: "raise",
    do: (
      <>
        Drag <b>score of the chosen cell</b> up by at least 2.
      </>
    ),
    target: "slider",
    reveals: ["slider"],
    check: (e) => e.type === "score" && e.t === 5 && e.s === 3 && (e.delta as number) >= 2,
    observe: (e) => (
      <>
        “ball → small” rose from {s(e.w0)} to {s(e.w1)}. Every other weight in ball’s row fell, all by the same factor ({s(e.factor)}×), and no other
        row changed at all: softmax works row by row.
      </>
    ),
  },
  {
    id: "future",
    do: (
      <>
        Click a hatched cell, for example where <b>small</b> looks at <b>ball</b>.
      </>
    ),
    target: "scores",
    check: (e) => e.type === "masked",
    observe: (e) => (
      <>
        “{s(e.word)}” comes after “{s(e.query)}”. The mask sets that score to −∞ before the softmax, and exp(−∞) = 0: whatever the query and key are,
        the weight stays 0.
      </>
    ),
  },
  {
    id: "big",
    do: (
      <>
        Pick any white cell and drag its score all the way up, to 8.
      </>
    ),
    target: "slider",
    check: (e) => e.type === "score" && (e.v as number) >= 7.9,
    observe: (e) => (
      <>
        “{s(e.query)}” now gives {s(e.w1)} to “{s(e.word)}”: the row is almost one-hot. A head can spread its attention or put almost all of it on
        one word, and the scores alone decide which.
      </>
    ),
  },
];

export function Scores() {
  const guide = useGuide("att-scores", STEPS);
  const [cell, setCell] = useState<[number, number]>([5, 4]);
  const [edits, setEdits] = useState<Record<string, number>>({});
  const [note, setNote] = useState<string | null>(null);
  const S = SCORES.map((r, t) => r.map((v, j) => (j > t ? -Infinity : (edits[key(t, j)] ?? v))));
  const A = S.map(softmax);
  const [t, j] = cell;

  const pick = (ti: number, si: number) => {
    if (si > ti) {
      setNote(`“${WORDS[si]}” comes after “${WORDS[ti]}”: this score is masked (−∞), its weight is always 0.`);
      guide.report({ type: "masked", t: ti, s: si, query: WORDS[ti], word: WORDS[si] });
      return;
    }
    setNote(null);
    setCell([ti, si]);
    guide.report({ type: "cell", t: ti, s: si, score: S[ti][si].toFixed(1), w: pct(A[ti][si]) });
  };

  const setScore = (v: number) => {
    const before = A[t];
    const S2 = S.map((r) => [...r]);
    S2[t][j] = v;
    const after = softmax(S2[t]);
    const other = before.findIndex((_, i) => i !== j && i <= t);
    setEdits({ ...edits, [key(t, j)]: v });
    guide.report({
      type: "score",
      t,
      s: j,
      v,
      delta: v - SCORES[t][j],
      w0: pct(softmax(SCORES[t].map((x, i) => (i > t ? -Infinity : x)))[j]),
      w1: pct(after[j]),
      factor: other >= 0 ? (after[other] / before[other]).toFixed(2) : "1",
      query: WORDS[t],
      word: WORDS[j],
    });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="grid gap-5 lg:grid-cols-2">
          <GuideTarget guide={guide} id="scores" className="p-1">
            <Heatmap m={S} kind="score" row={t} cell={cell} onCell={pick} label="scores q·k / √d_h (click a cell)" size={40} />
          </GuideTarget>
          <Heatmap m={A} kind="weight" row={t} cell={cell} label="weights = softmax of each row" size={40} />
        </div>
        {note && (
          <p className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13.5px] text-ink-2" role="status">
            {note}
          </p>
        )}
        <div className="mt-4 grid items-end gap-4 sm:grid-cols-[1.6fr_1fr_1fr]">
          {guide.visible("slider") ? (
            <GuideTarget guide={guide} id="slider" block className="p-1">
              <Slider
                label={
                  <>
                    score of the chosen cell: {WORDS[t]} → {WORDS[j]}
                  </>
                }
                value={S[t][j]}
                min={-4}
                max={8}
                step={0.1}
                onChange={setScore}
                format={(v) => fmt(v)}
                color="var(--k)"
              />
            </GuideTarget>
          ) : (
            <div className="text-[13.5px] text-ink-3">The chosen cell is outlined in both matrices.</div>
          )}
          <Mini label={`weight ${WORDS[t]} → ${WORDS[j]}`} value={pct(A[t][j])} />
          <Mini label={`row “${WORDS[t]}” adds up to`} value={pct(A[t].reduce((a, b) => a + b, 0))} />
        </div>
        {Object.keys(edits).length > 0 && (
          <div className="mt-3">
            <Button
              variant="ghost"
              onClick={() => {
                setEdits({});
                setNote(null);
              }}
            >
              Reset all scores
            </Button>
          </div>
        )}
        <ReadKey
          items={[
            { sym: Sym.box("color-mix(in srgb, var(--k) 60%, var(--surface))"), label: "a high score (query and key match)" },
            { sym: Sym.box("color-mix(in srgb, var(--v) 70%, var(--surface))"), label: "a large weight" },
            { sym: Sym.box("repeating-linear-gradient(135deg, var(--surface-2) 0 3px, var(--grid) 3px 5px)", "var(--axis)"), label: "a later word: masked" },
            { sym: <b className="text-[12px] text-[var(--q)]">row</b>, label: "one query: the word that looks back" },
          ]}
        />
        <InTheCode
          title="scores, mask and softmax"
          source="notebooks/char_gpt_model.py · CausalSelfAttention.forward"
          code={`scores = q @ k.transpose(-2, -1) / math.sqrt(dh)                   # (B, H, T, T)\natt = torch.softmax(scores.masked_fill(~self.mask[:T, :T], float("-inf")), dim=-1)`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            softmax([{S[t].slice(0, t + 1).map((v) => v.toFixed(1)).join(", ")}]) = [{A[t].slice(0, t + 1).map((v) => v.toFixed(2)).join(", ")}]
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
