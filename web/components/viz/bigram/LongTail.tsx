"use client";

import { useMemo } from "react";
import { Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { coverage, rankFrequency } from "@/lib/math/bigram";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Loading, Mini, int, useCorpus } from "./shared";

/**
 * Scene 1 (Section 1.5): the rank–frequency curve of the words of the stories, Zipf's reference line, and the share
 * of the text covered by the k most frequent words. Why the models of the course do not use one token per word.
 */

const s = (v: unknown) => String(v);
const pc = (v: number) => `${(v * 100).toFixed(v < 0.995 ? 0 : 1)}%`;
const compact = (v: number) => (v >= 1e6 ? `${Math.round(v / 1e6)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(Math.round(v)));
const near = (k: number, t: number) => k >= t * 0.85 && k <= t * 1.15;

const STEPS: Step[] = [
  {
    id: "ten",
    do: (
      <>
        Set <b>the k most frequent words</b> to about <b>10</b>.
      </>
    ),
    target: "k",
    check: (e) => e.type === "k" && near(e.k as number, 10),
    observe: (e) => (
      <>
        {s(e.k)} words cover {s(e.cov)} of everything written: {s(e.top)}. Small words such as these appear in every sentence.
      </>
    ),
  },
  {
    id: "hundred",
    do: (
      <>
        Now about <b>100</b>.
      </>
    ),
    target: "k",
    check: (e) => e.type === "k" && near(e.k as number, 100),
    observe: (e) => (
      <>
        {s(e.cov)} with only {s(e.k)} words. Each step of 10× in the rank costs roughly 10× in frequency: the straight line on the log–log chart.
      </>
    ),
  },
  {
    id: "thousand",
    do: (
      <>
        Now about <b>1,000</b>.
      </>
    ),
    target: "k",
    check: (e) => e.type === "k" && near(e.k as number, 1000),
    observe: (e) => (
      <>
        {s(e.cov)}. The other {s(e.rest)} words share the remaining {s(e.left)} of the text.
      </>
    ),
  },
  {
    id: "all",
    do: (
      <>
        Move it all the way to the right.
      </>
    ),
    target: "k",
    check: (e) => e.type === "k" && (e.k as number) === (e.distinct as number),
    observe: (e) => (
      <>
        {s(e.once)} of the {s(e.distinctS)} words occur only once in 3.2 million words. A model with one token per word would see a single example of each of them,
        and new stories would still bring words it has never seen.
      </>
    ),
  },
];

export function LongTail() {
  const corpus = useCorpus();
  const guide = useGuide("bg-tail", STEPS);
  const [lk, setLk] = useUrlState("b1", 1.5, parseNum(0, 4));
  const curve = useMemo(() => (corpus && corpus !== "missing" ? rankFrequency(corpus.d.words.rle) : []), [corpus]);
  if (!corpus || corpus === "missing") return <Loading corpus={corpus} />;
  const w = corpus.d.words;
  const maxL = Math.ceil(Math.log10(w.distinct) * 100) / 100; // the right end of the slider means all words
  const k = Math.min(w.distinct, Math.round(Math.pow(10, lk)));
  const cov = coverage(w.rle, k, w.total);
  const f1 = w.rle[0][0];

  const set = (v: number) => {
    setLk(v);
    const kk = Math.min(w.distinct, Math.round(Math.pow(10, v)));
    const c = coverage(w.rle, kk, w.total);
    guide.report({
      type: "k",
      k: kk,
      cov: pc(c),
      left: pc(1 - c),
      rest: int(w.distinct - kk),
      distinct: w.distinct,
      distinctS: int(w.distinct),
      once: int(w.once),
      top: w.top
        .slice(0, Math.min(kk, 10))
        .map(([x]) => `“${x}”`)
        .join(", "),
    });
  };

  const ly = (f: number) => Math.log10(f);
  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <GuideTarget guide={guide} id="k" block className="p-1">
          <Slider
            label="the k most frequent words"
            value={Math.min(lk, maxL)}
            min={0}
            max={maxL}
            step={0.01}
            format={() => int(k)}
            onChange={set}
            hint="The slider is logarithmic: each fifth of it is 10× more words."
          />
        </GuideTarget>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Mini label={`share of the text covered by the top ${int(k)}`} value={pc(cov)} />
          <Mini label="distinct words" value={int(w.distinct)} sub={`in ${int(w.total)} words of text`} />
          <Mini label="words that occur once" value={int(w.once)} sub={`${Math.round((w.once / w.distinct) * 100)}% of all distinct words`} />
          <Mini label="characters instead" value={corpus.V} sub={`symbols; even q occurs ${int(corpus.d.unigram[corpus.idx("q")])} times`} />
        </div>
        <div className="mt-4">
          <LineChart
            height={300}
            xLog
            xDomain={[1, w.distinct]}
            yDomain={[0, Math.ceil(ly(f1) * 10) / 10]}
            xLabel="rank of the word (1 = most frequent)"
            yLabel="how often it occurs"
            xFormat={(v) => int(v)}
            xTicks={3}
            yFormat={(v) => compact(Math.pow(10, v))}
            vlines={[{ x: Math.max(1, k), label: `top ${int(k)}` }]}
            series={[
              { id: "obs", label: "the words of the stories", color: "var(--q)", mode: "markers", points: curve.map((p) => ({ x: p.r, y: ly(p.f) })) },
              {
                id: "zipf",
                label: "Zipf's law: f(1) / rank",
                color: "var(--k)",
                dash: "5 4",
                points: [1, 10, 100, 1000, w.distinct].map((r) => ({ x: r, y: ly(f1 / r) })),
              },
            ]}
            caption="Both axes are logarithmic: a straight line means the frequency falls like a power of the rank."
          />
        </div>
        <div className="mt-2 text-[13px] text-ink-2">
          The most frequent words:{" "}
          {w.top.slice(0, 12).map(([x, n]) => (
            <span key={x} className="mr-2 inline-block font-mono">
              {x} <span className="text-ink-3">{int(n)}</span>
            </span>
          ))}
        </div>
        <InTheCode
          title="the numbers of the notebook"
          source="Notebook 1 · Section 1.5, after the rank–frequency plot (given code)"
          code={`n_once = sum(1 for n in word_counts.values() if n == 1)\nprint(f"{len(word_counts):,} distinct words; {n_once:,} of them ({n_once / len(word_counts):.0%}) occur only once")\nfor k in [10, 100, 1000]:\n    print(f"the {k:>4} most frequent words cover {coverage(word_counts, k):.1%} of the text")`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            {int(w.distinct)} distinct words; {int(w.once)} of them ({Math.round((w.once / w.distinct) * 100)}%) occur only once
            {[10, 100, 1000].map((kk) => (
              <div key={kk}>
                the {String(kk).padStart(4, " ")} most frequent words cover {(coverage(w.rle, kk, w.total) * 100).toFixed(1)}% of the text
              </div>
            ))}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
