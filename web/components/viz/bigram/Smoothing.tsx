"use client";

import { useMemo } from "react";
import { Segmented, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { bitsPerChar, unseen } from "@/lib/math/bigram";
import { parseChoice, parseNum, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Loading, Mini, bits, int, shown, useCorpus, type Corpus } from "./shared";

/**
 * Scene 5 (Section 3.3, add-α smoothing): validation and training bits per character of the bigram model as a
 * function of α, for training texts of 2,000 characters up to all 16 million. α = 0 gives infinitely many bits as
 * soon as the validation text contains a pair the training text never had.
 */

const s = (v: unknown) => String(v);
const SIZES = ["2000", "20000", "200000", "all"] as const;
type Size = (typeof SIZES)[number];
const ZERO = -3.5; // slider positions below -3 mean α = 0
const alphaOf = (x: number) => (x < -3 ? 0 : Math.pow(10, x));
const fmtA = (a: number) => (a === 0 ? "0" : a >= 1 ? (Math.round(a * 10) / 10).toString() : String(Number(a.toPrecision(2))));
const GRID = Array.from({ length: 51 }, (_, i) => Math.pow(10, -3 + (i * 5) / 50));

function curves(c: Corpus, size: Size) {
  const N = c.prefixN[size];
  return {
    val: GRID.map((a) => ({ x: a, y: bitsPerChar(N, c.M, c.V, a) })),
    train: GRID.map((a) => ({ x: a, y: bitsPerChar(N, N, c.V, a) })),
  };
}

function examples(c: Corpus, size: Size) {
  const N = c.prefixN[size];
  const letter = (i: number) => /[a-z ]/i.test(c.chars[i]);
  const list: [number, number][] = [];
  for (let i = 0; i < c.M.length; i++) if (c.M[i] > 0 && N[i] === 0) list.push([c.M[i] * (letter(Math.floor(i / c.V)) && letter(i % c.V) ? 1e9 : 1), i]);
  return list
    .sort((x, y) => y[0] - x[0])
    .slice(0, 3)
    .map(([, i]) => `“${shown(c.chars[Math.floor(i / c.V)])}${shown(c.chars[i % c.V])}”`)
    .join(", ");
}

const STEPS: Step[] = [
  {
    id: "zero",
    do: (
      <>
        Slide <b>α</b> all the way to the left, to <b>0</b>.
      </>
    ),
    target: "alpha",
    check: (e) => e.type === "alpha" && e.alpha === 0 && e.size === "all",
    observe: (e) => (
      <>
        Infinitely many bits. {s(e.occ)} times the validation text has a pair that never occurred in 16 million training characters ({s(e.kinds)} kinds, such as {s(e.ex)}).
        Probability 0 means infinite surprise, and one such pair makes the average infinite.
      </>
    ),
  },
  {
    id: "one",
    do: (
      <>
        Set <b>α</b> to <b>1</b>, the value of the notebook.
      </>
    ),
    target: "alpha",
    check: (e) => e.type === "alpha" && (e.alpha as number) >= 0.9 && (e.alpha as number) <= 1.1 && e.size === "all",
    observe: (e) => (
      <>
        {s(e.val)} bits per character. With this much text, α barely matters: the curve is flat from 0.001 to 10, because adding α to counts of thousands changes almost
        nothing.
      </>
    ),
  },
  {
    id: "small",
    do: (
      <>
        Train on only the first <b>2,000</b> characters.
      </>
    ),
    target: "size",
    reveals: ["size"],
    check: (e) => e.type === "size" && e.size === "2000",
    observe: (e) => (
      <>
        {s(e.stories)} stories. Now {s(e.kinds)} kinds of validation pairs were never seen. On its own training text the model needs {s(e.train)} bits, on new stories
        {" "}{s(e.val)}: it learned its few stories, not English.
      </>
    ),
  },
  {
    id: "best",
    do: (
      <>
        Move <b>α</b> to where the validation curve is lowest.
      </>
    ),
    target: "alpha",
    check: (e) => e.type === "alpha" && e.size === "2000" && (e.valN as number) <= (e.best as number) + 0.02,
    observe: (e) => (
      <>
        α = {s(e.a)}: {s(e.val)} bits. Less α trusts the few counts too much, so unseen pairs stay very expensive; more α flattens every row towards “anything can
        follow”. The best α depends on how much data there is.
      </>
    ),
  },
];

export function Smoothing() {
  const corpus = useCorpus();
  const guide = useGuide("bg-alpha", STEPS);
  const [size, setSize] = useUrlState<Size>("b5n", "all", parseChoice(SIZES));
  const [x, setX] = useUrlState("b5a", 0, parseNum(ZERO, 2));
  const all = useMemo(
    () => (corpus && corpus !== "missing" ? Object.fromEntries(SIZES.map((z) => [z, curves(corpus, z)])) : null) as Record<Size, ReturnType<typeof curves>> | null,
    [corpus],
  );
  if (!corpus || corpus === "missing" || !all) return <Loading corpus={corpus === "missing" ? "missing" : null} />;
  const { V, M, d } = corpus;
  const alpha = alphaOf(x);
  const N = corpus.prefixN[size];

  const state = (z: Size, a: number) => {
    const Nz = corpus.prefixN[z];
    const val = bitsPerChar(Nz, M, V, a);
    const train = bitsPerChar(Nz, Nz, V, a);
    const u = unseen(Nz, M);
    const best = Math.min(...all[z].val.map((p) => p.y));
    return {
      size: z,
      alpha: a,
      a: fmtA(a),
      val: bits(val),
      valN: val,
      train: bits(train),
      best,
      kinds: int(u.kinds),
      occ: int(u.occurrences),
      ex: examples(corpus, z),
      stories: z === "all" ? int(d.n_stories) : int(d.prefixes[z].stories),
    };
  };
  const st = state(size, alpha);
  const c = all[size];

  const sizeLabel = (z: Size) => (z === "all" ? "all 16 million" : int(Number(z)));

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="grid gap-4 md:grid-cols-2">
          <GuideTarget guide={guide} id="alpha" block className="p-1">
            <Slider
              label="α: how many extra times every pair is counted"
              value={x}
              min={ZERO}
              max={2}
              step={0.05}
              format={(v) => fmtA(alphaOf(v))}
              onChange={(v) => {
                setX(v);
                guide.report({ type: "alpha", ...state(size, alphaOf(v)) });
              }}
              hint="Logarithmic: 0, then 0.001 … 100."
            />
          </GuideTarget>
          <GuideTarget guide={guide} id="size" block className="p-1">
            <Segmented
              label="training text: the first … characters"
              value={size}
              options={SIZES.map((z) => ({ value: z, label: sizeLabel(z) }))}
              onChange={(z) => {
                setSize(z);
                guide.report({ type: "size", ...state(z, alpha) });
              }}
              size="sm"
            />
          </GuideTarget>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Mini label="bits per character, validation" value={st.val} tone={alpha === 0 && st.valN === Infinity ? "bad" : undefined} sub={`α = ${st.a}`} />
          <Mini label="bits per character, training text" value={st.train} sub={`${st.stories} stories`} />
          <Mini label="validation pairs never seen in training" value={`${st.occ}×`} sub={`${st.kinds} kinds${st.ex ? `, e.g. ${st.ex}` : ""}`} />
        </div>
        <div className="mt-4">
          <LineChart
            height={280}
            xLog
            xDomain={[0.001, 100]}
            yDomain={[2.5, 6.5]}
            xLabel="α (logarithmic)"
            yLabel="bits per character"
            xFormat={(v) => fmtA(v)}
            xTicks={4}
            yFormat={(v) => v.toFixed(1)}
            vlines={alpha > 0 ? [{ x: alpha, label: `α = ${fmtA(alpha)}` }] : []}
            hline={{ y: Math.log2(V), label: "every character equally likely" }}
            series={[
              { id: "val", label: "validation stories", color: "var(--q)", points: c.val },
              { id: "train", label: "the training text itself", color: "var(--k)", dash: "5 4", points: c.train },
            ]}
            caption={`Training text: ${sizeLabel(size)} characters. At α = 0 (not on the logarithmic axis) the validation value is ${bits(bitsPerChar(N, M, V, 0))}.`}
          />
        </div>
        <InTheCode
          title="the formula of the notebook"
          source="Notebook 1 · Section 3.3"
          code={`# add-α smoothing: every pair counts α extra times\np(b | a) = (count(a → b) + α) / (count(a) + α·V)        # V = ${V}`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            α = {st.a}: validation {st.val}, training {st.train} bits per character
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
