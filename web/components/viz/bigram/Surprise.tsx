"use client";

import { useState } from "react";
import { Segmented } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { END, InTheCode, Loading, Mini, bits, pct, shown, useCorpus, type Corpus } from "./shared";

/**
 * Scene 4 (Section 3.3): the surprise −log2 p of every character of a text under three models (uniform, character
 * frequencies, bigram), and their averages on the validation stories.
 */

const s = (v: unknown) => String(v);
const MODELS = ["uniform", "unigram", "bigram"] as const;
type Model = (typeof MODELS)[number];
const LABEL: Record<Model, string> = { uniform: "every character equally likely", unigram: "character frequencies", bigram: "bigram" };
const DEFAULT = "Once upon a time, there was a queen.";
const MAXB = 12;

type Char = { c: string; prev: string; p: number; b: number };

function score(c: Corpus, text: string, model: Model): Char[] {
  const { V, P, idx, d } = c;
  const out: Char[] = [];
  let prev = END;
  for (const ch of text) {
    const b = idx(ch);
    let p: number;
    if (model === "uniform") p = 1 / V;
    else if (model === "unigram") p = (d.unigram[b] + 1) / (d.train_chars + V);
    else p = P[idx(prev) * V + b];
    out.push({ c: ch, prev, p, b: -Math.log2(p) });
    prev = ch;
  }
  return out;
}

const STEPS: Step[] = [
  {
    id: "uniform",
    do: (
      <>
        Choose <b>every character equally likely</b>.
      </>
    ),
    target: "model",
    check: (e) => e.type === "model" && e.model === "uniform",
    observe: (e) => (
      <>
        Every bar has the same height: p = 1/{s(e.V)} for every character, so each costs log₂ {s(e.V)} = {s(e.avg)} bits. This is the cost of knowing nothing.
      </>
    ),
  },
  {
    id: "unigram",
    do: (
      <>
        Choose <b>character frequencies</b>.
      </>
    ),
    target: "model",
    check: (e) => e.type === "model" && e.model === "unigram",
    observe: (e) => (
      <>
        Frequent characters got cheap (the space: {s(e.space)} bits), rare ones expensive (“{s(e.worst)}”: {s(e.worstB)} bits). On average {s(e.avg)} bits per
        character, without looking at any context.
      </>
    ),
  },
  {
    id: "bigram",
    do: (
      <>
        Choose <b>bigram</b> and click the <b>u</b> of “queen”.
      </>
    ),
    target: "strip",
    reveals: [],
    check: (e) => e.type === "pick" && e.model === "bigram" && e.prev === "q" && e.c === "u",
    observe: (e) => (
      <>
        p(u | q) = {s(e.p)}: {s(e.b)} bits. The “q” before it was the expensive one, {s(e.qb)} bits, because few words start with q. Context makes some characters
        almost free.
      </>
    ),
  },
  {
    id: "own",
    do: (
      <>
        Type your own sentence into the box, with a strange word in it.
      </>
    ),
    target: "text",
    check: (e) => e.type === "text" && e.model === "bigram" && e.changed === true && (e.n as number) >= 8,
    observe: (e) => (
      <>
        {s(e.avg)} bits per character. The most expensive: “{s(e.worst)}” after “{s(e.worstPrev)}”, {s(e.worstB)} bits. A low average means the model
        expected your text; it can also compress it to about that many bits per character.
      </>
    ),
  },
];

export function Surprise() {
  const corpus = useCorpus();
  const guide = useGuide("bg-bits", STEPS);
  const [model, setModel] = useUrlState<Model>("b4", "bigram", parseChoice(MODELS));
  const [text, setText] = useState(DEFAULT);
  const [pick, setPick] = useState<number | null>(null);
  if (!corpus || corpus === "missing") return <Loading corpus={corpus} />;
  const { V, d, chars } = corpus;
  const clean = (t: string) => [...t].filter((c) => c !== END && chars.includes(c)).join("").slice(0, 160);
  const sc = score(corpus, text, model);
  const avg = sc.reduce((a, x) => a + x.b, 0) / Math.max(1, sc.length);
  const sel = pick !== null && pick < sc.length ? pick : null;

  const summary = (m: Model, t: string) => {
    const r = score(corpus, t, m);
    const a = r.reduce((x, y) => x + y.b, 0) / Math.max(1, r.length);
    let w = 0;
    r.forEach((x, i) => {
      if (x.b > r[w].b) w = i;
    });
    const sp = r.find((x) => x.c === " ");
    return {
      avg: a.toFixed(2),
      worst: shown(r[w]?.c ?? ""),
      worstPrev: r[w] ? shown(r[w].prev) : "",
      worstB: r[w]?.b.toFixed(1),
      space: sp ? sp.b.toFixed(1) : "–",
      n: r.length,
    };
  };

  const choose = (m: Model) => {
    setModel(m);
    guide.report({ type: "model", model: m, V, ...summary(m, text) });
  };
  const onPick = (i: number) => {
    setPick(i);
    const x = sc[i];
    const q = sc.findIndex((y, j) => j < i && y.c === "q" && sc[j + 1]?.c === "u");
    guide.report({ type: "pick", model, c: x.c, prev: x.prev, p: pct(x.p), b: x.b.toFixed(2), qb: q >= 0 ? sc[q].b.toFixed(1) : "–" });
  };
  const onText = (t: string) => {
    const c = clean(t);
    setText(c);
    setPick(null);
    guide.report({ type: "text", model, changed: c !== DEFAULT, ...summary(model, c) });
  };

  const refs: [Model, number][] = [
    ["uniform", Math.log2(V)],
    ["unigram", d.ref.bpc_unigram],
    ["bigram", d.ref.bpc_bigram],
  ];

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-4">
          <GuideTarget guide={guide} id="model" className="p-1">
            <Segmented label="the model" value={model} options={MODELS.map((m) => ({ value: m, label: LABEL[m] }))} onChange={choose} />
          </GuideTarget>
        </div>
        <GuideTarget guide={guide} id="text" block className="mt-3 p-1">
          <label htmlFor="bits-text" className="mb-1 block text-[14px] text-ink-2">
            the text
          </label>
          <textarea
            id="bits-text"
            value={text}
            onChange={(e) => onText(e.target.value)}
            rows={2}
            spellCheck={false}
            className="sb-focus w-full resize-y rounded-lg border border-line bg-surface-2 p-2 font-mono text-[14px] text-ink"
          />
        </GuideTarget>
        <GuideTarget guide={guide} id="strip" block className="mt-3 p-1">
          <div className="flex flex-wrap gap-y-2 font-mono text-[15px]" aria-label="the text, one box per character, with its surprise">
            {sc.map((x, i) => (
              <button
                key={i}
                type="button"
                data-char={i}
                onClick={() => onPick(i)}
                title={`${shown(x.c)}: p = ${pct(x.p)}, ${x.b.toFixed(2)} bits`}
                className="sb-focus flex w-[1.4em] flex-col items-center rounded-sm"
              >
                <span
                  className="flex h-[1.7em] w-full items-center justify-center rounded-sm"
                  style={{ outline: i === sel ? "2px solid var(--q)" : undefined, color: x.c === " " ? "var(--ink-3)" : "var(--ink)" }}
                >
                  {shown(x.c)}
                </span>
                <span className="mt-0.5 flex h-8 w-[70%] items-end" aria-hidden>
                  <span className="w-full rounded-t-sm" style={{ height: `${Math.min(1, x.b / MAXB) * 100}%`, background: x.b > MAXB ? "var(--critical)" : "var(--k)", opacity: 0.85 }} />
                </span>
              </button>
            ))}
          </div>
        </GuideTarget>
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1.5fr]">
          <Mini label="average for this text" value={`${avg.toFixed(2)} bits / char`} sub={LABEL[model]} />
          {sel !== null ? (
            <Mini
              label={model === "bigram" ? `p(${shown(sc[sel].c)} | ${shown(sc[sel].prev)})` : `p(${shown(sc[sel].c)})`}
              value={pct(sc[sel].p)}
              sub={`surprise −log₂ p = ${sc[sel].b.toFixed(2)} bits`}
            />
          ) : (
            <Mini label="one character" value="click a box" sub="its probability and surprise" />
          )}
          <div className="rounded-lg border border-line px-3 py-2 text-[13px]">
            <div className="text-[12px] text-ink-3">on all validation stories ({(d.val_chars / 1e6).toFixed(1)} M characters)</div>
            {refs.map(([m, v]) => (
              <div key={m} className={`flex justify-between gap-3 ${m === model ? "font-semibold text-ink" : "text-ink-2"}`}>
                <span>{LABEL[m]}</span>
                <span className="font-mono tabular-nums">{bits(v)}</span>
              </div>
            ))}
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--k)"), label: "the surprise of the character: −log₂ of the probability the model gave it (taller = less expected)" },
            { sym: Sym.box("var(--critical)"), label: `more than ${MAXB} bits: a pair the model has (almost) never seen` },
          ]}
        />
        <InTheCode
          title="the two baselines"
          source="Notebook 1 · Section 3.3, after your bits_per_char_bigram (given code)"
          code={`freq = Counter(text)  # the unigram model: character frequencies, smoothed with alpha = 1\nunigram_bits = [-math.log2((freq[ch] + 1) / (len(text) + vocab_size)) for ch in val_small[1:]]\nbpc_unigram = sum(unigram_bits) / len(unigram_bits)\nprint(f"uniform model: {math.log2(vocab_size):.3f} bits per character")`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">uniform model: {Math.log2(V).toFixed(3)} bits per character</div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
