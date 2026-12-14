"use client";

import { Segmented, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { softmax } from "@/lib/math/attention";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, PointsPlot, SCORES, VALUES, WORDS, pct } from "./shared";

/**
 * Scene 4 (Figure 2, Y = AV): the output of one word is the weighted average of the value vectors of the words up to
 * it. Scale all scores: at 0 the plain average of Scene 1, large values copy one word.
 */

const s = (v: unknown) => String(v);
const weightsOf = (t: number, f: number) => softmax(SCORES[t].map((x, j) => (j > t ? -Infinity : x * f)));
const top = (w: number[]) => w.indexOf(Math.max(...w));
const fmtV = (v: number[]) => `(${v.map((x) => x.toFixed(2).replace("-", "−")).join(", ")})`;

const STEPS: Step[] = [
  {
    id: "zero",
    do: (
      <>
        Drag <b>scale the scores</b> down to 0.
      </>
    ),
    target: "scale",
    check: (e) => e.type === "scale" && e.f === 0,
    observe: (e) => (
      <>
        All scores of “{s(e.word)}” are now 0, so each of the {s(e.n)} words gets {s(e.w)}. The output, the diamond, is the plain average from Scene 1.
      </>
    ),
  },
  {
    id: "max",
    do: (
      <>
        Now drag it all the way up, to 5.
      </>
    ),
    target: "scale",
    check: (e) => e.type === "scale" && (e.f as number) >= 5,
    observe: (e) => (
      <>
        “{s(e.top)}” gets {s(e.wtop)}, and the diamond sits almost on its point: the head (almost) copies the value of one word. Between the two
        extremes, it mixes.
      </>
    ),
  },
  {
    id: "lily",
    do: (
      <>
        Choose the word <b>Lily</b>.
      </>
    ),
    target: "words",
    reveals: ["words"],
    check: (e) => e.type === "word" && e.t === 0,
    observe: () => <>Lily sees only itself: weight 100% at any scale, and its output is its own value. The first position never mixes.</>,
  },
];

export function MixValues() {
  const guide = useGuide("att-values", STEPS);
  const [t, setT] = useUrlState("a4", 5, parseNum(0, 5));
  const [f, setF] = useUrlState("a4f", 1, parseNum(0, 5));
  const w = weightsOf(t, f);
  const out = [0, 1].map((d) => w.reduce((a, x, j) => a + x * VALUES[j][d], 0));
  const order = w
    .map((x, j) => [x, j] as const)
    .filter(([, j]) => j <= t)
    .sort((a, b) => b[0] - a[0]);

  const pick = (ti: number) => {
    setT(ti);
    guide.report({ type: "word", t: ti });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        {guide.visible("words") && (
          <GuideTarget guide={guide} id="words" className="mb-4 p-1">
            <Segmented label="the word that looks back" value={t} options={WORDS.map((x, i) => ({ value: i, label: x }))} onChange={pick} size="sm" />
          </GuideTarget>
        )}
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <PointsPlot weights={w} row={t} onPick={guide.visible("words") ? pick : undefined} />
          <div className="flex min-w-0 flex-col gap-4">
            <GuideTarget guide={guide} id="scale" block className="p-1">
              <Slider
                label="scale the scores"
                value={f}
                min={0}
                max={5}
                step={0.25}
                onChange={(v) => {
                  setF(v);
                  const ww = weightsOf(t, v);
                  const k = top(ww);
                  guide.report({ type: "scale", f: v, word: WORDS[t], n: t + 1, w: pct(ww[0]), top: WORDS[k], wtop: pct(ww[k]) });
                }}
                format={(v) => `× ${v}`}
                color="var(--k)"
                hint="× 1 is the head as it is; like 1/temperature in sampling"
              />
            </GuideTarget>
            <div>
              <div className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">weights of “{WORDS[t]}”</div>
              <div className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-x-2 gap-y-1 text-[13px]">
                {order.map(([x, j]) => (
                  <WeightRow key={j} word={WORDS[j]} w={x} />
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-line px-3 py-2 font-mono text-[12.5px] leading-relaxed text-ink-2">
              out = {order.map(([x, j]) => `${x.toFixed(2)}·v_${WORDS[j]}`).join(" + ")}
              <br />= <b className="text-ink">{fmtV(out)}</b>
            </div>
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "the value vector of a word (what it passes on)" },
            { sym: Sym.arrow("var(--v)"), label: "thicker line = larger weight" },
            { sym: Sym.box("var(--predict)"), label: "the output: the weighted average of the values" },
          ]}
        />
        <InTheCode
          title="the weighted sum of the values"
          source="notebooks/char_gpt_model.py · CausalSelfAttention.forward"
          code={`att = torch.softmax(scores.masked_fill(~self.mask[:T, :T], float("-inf")), dim=-1)\ny = att @ v                                                        # (B, H, T, d_h)`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            att[{t}] @ v = {fmtV(out)}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function WeightRow({ word, w }: { word: string; w: number }) {
  return (
    <>
      <div className="truncate text-ink-2">{word}</div>
      <div className="h-3.5 overflow-hidden rounded bg-surface-2">
        <div className="h-full rounded transition-[width] duration-300" style={{ width: `${w * 100}%`, background: "var(--v)" }} />
      </div>
      <div className="text-right font-mono tabular-nums text-ink-2">{pct(w)}</div>
    </>
  );
}
