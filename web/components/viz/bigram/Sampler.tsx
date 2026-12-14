"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { draw } from "@/lib/math/bigram";
import { mulberry32 } from "@/lib/math/random";
import { END, InTheCode, Loading, Mini, RowBars, pct, shown, useCorpus, wordsOf, type Corpus } from "./shared";

/**
 * Scene 3 (Sections 3.2 and 4.6): the bigram model writes a story one character at a time. Every draw looks at the
 * previous character only. At the end: how many of the "words" are real words of the stories.
 */

const s = (v: unknown) => String(v);
const MAX = 300;

type Draw = { c: number; p: number; prev: number };

function realWords(c: Corpus, text: string) {
  const ws = wordsOf(text);
  const real = ws.filter((w) => c.vocab.has(w));
  const long = real.filter((w) => w.length >= 5);
  return { n: ws.length, real: real.length, longest: [...new Set(long)].sort((a, b) => b.length - a.length).slice(0, 3) };
}

const STEPS: Step[] = [
  {
    id: "one",
    do: (
      <>
        Press <b>Next character</b>.
      </>
    ),
    target: "next",
    check: (e) => e.type === "draw",
    observe: (e) => (
      <>
        A story starts after the separator “|”, so the model looked at the row of “|” and drew “{s(e.c)}” (probability {s(e.p)}). Most stories begin with “Once”.
      </>
    ),
  },
  {
    id: "more",
    do: (
      <>
        Press <b>Next character</b> four more times and watch the bars.
      </>
    ),
    target: "next",
    check: (e, since) => e.type === "draw" && since.filter((x) => x.type === "draw").length >= 4,
    observe: (e) => (
      <>
        Each draw uses only the row of the character just written: now the row of “{s(e.prev)}”. The model never sees the rest of the text.
      </>
    ),
  },
  {
    id: "rest",
    do: (
      <>
        Press <b>Write the rest</b>.
      </>
    ),
    target: "rest",
    reveals: ["rest"],
    check: (e) => e.type === "done",
    observe: (e) => (
      <>
        {s(e.len)} characters. Letters, spaces and full stops sit in plausible places, but only {s(e.real)} of the {s(e.n)} “words” are real words of the stories.
      </>
    ),
  },
  {
    id: "again",
    do: (
      <>
        Press <b>New story</b>, then <b>Write the rest</b> again.
      </>
    ),
    target: "new",
    reveals: ["new"],
    check: (e, since) => e.type === "done" && since.some((x) => x.type === "new"),
    observe: (e) => (
      <>
        Again {s(e.real)} of {s(e.n)} real words, almost all short ones{e.longest ? <> (the longest: {s(e.longest)})</> : null}. One character of memory gives the
        texture of English, not its words.
      </>
    ),
  },
];

export function Sampler() {
  const corpus = useCorpus();
  const guide = useGuide("bg-sample", STEPS);
  const [seed, setSeed] = useState(1);
  const [draws, setDraws] = useState<Draw[]>([]);
  const rng = useRef(mulberry32(1));
  if (!corpus || corpus === "missing") return <Loading corpus={corpus} />;
  const { V, P, chars, idx } = corpus;
  const end = idx(END);
  const last = draws.length ? draws[draws.length - 1] : null;
  const finished = !!last && (last.c === end || draws.length >= MAX);
  const ctx = last ? last.c : end;
  const text = draws
    .filter((d) => d.c !== end)
    .map((d) => chars[d.c])
    .join("");

  const one = (prev: number): Draw => {
    const row = P.subarray(prev * V, (prev + 1) * V);
    const c = draw(row, rng.current());
    return { c, p: row[c], prev };
  };

  const next = () => {
    if (finished) return;
    const d = one(ctx);
    setDraws([...draws, d]);
    guide.report({ type: "draw", c: shown(chars[d.c]), p: pct(d.p), prev: shown(chars[d.c]), n: draws.length + 1 });
  };

  const rest = () => {
    if (finished) return;
    const out = [...draws];
    let prev = ctx;
    while (out.length < MAX) {
      const d = one(prev);
      out.push(d);
      if (d.c === end) break;
      prev = d.c;
    }
    setDraws(out);
    const t = out
      .filter((d) => d.c !== end)
      .map((d) => chars[d.c])
      .join("");
    const r = realWords(corpus, t);
    guide.report({ type: "done", len: t.length, n: r.n, real: r.real, longest: r.longest.map((w) => `“${w}”`).join(", ") });
  };

  const fresh = () => {
    const sd = seed + 1;
    setSeed(sd);
    rng.current = mulberry32(sd);
    setDraws([]);
    guide.report({ type: "new", seed: sd });
  };

  const rw = finished ? realWords(corpus, text) : null;
  const row = P.subarray((last ? last.prev : end) * V, ((last ? last.prev : end) + 1) * V);

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <GuideTarget guide={guide} id="next">
            <Button variant="primary" onClick={next} disabled={finished}>
              Next character
            </Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="rest">
            <Button onClick={rest} disabled={finished}>
              Write the rest
            </Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="new">
            <Button onClick={fresh}>New story</Button>
          </GuideTarget>
          <span className="ml-auto text-[13px] text-ink-3">story {seed}</span>
        </div>

        <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-1 text-[13px] text-ink-3">the story so far</div>
            <div
              className="min-h-[9rem] whitespace-pre-wrap break-words rounded-lg border border-line bg-surface-2 p-3 font-mono text-[14px] leading-relaxed text-ink"
              aria-live="polite"
              data-story
            >
              <span className="text-ink-3">|</span>
              {text}
              {last && last.c !== end && <span className="sr-only"> (last character: {shown(chars[last.c])})</span>}
              {!finished && <span className="ml-0.5 inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-[var(--k)]" aria-hidden />}
              {finished && last?.c === end && <span className="text-ink-3">|</span>}
            </div>
            {rw && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Mini label="real words of the stories" value={`${rw.real} of ${rw.n}`} sub={`${Math.round((rw.real / Math.max(1, rw.n)) * 100)}%`} />
                <Mini label="characters" value={text.length} sub={last?.c === end ? "the model drew “|”: the story ends" : `stopped at ${MAX}`} />
              </div>
            )}
          </div>
          <div>
            <div className="mb-2 text-[13px] text-ink-2">
              {last ? (
                <>
                  The row of <span className="rounded bg-surface-2 px-1 font-mono text-ink">{shown(chars[last.prev])}</span>: the drawn character is outlined
                </>
              ) : (
                <>
                  The row of <span className="rounded bg-surface-2 px-1 font-mono text-ink">|</span>: how stories begin
                </>
              )}
            </div>
            <RowBars p={row} chars={chars} k={7} mark={last?.c} />
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "p(next | the previous character): the row the model draws from" },
            { sym: Sym.box("transparent", "var(--k)"), label: "the character it drew" },
          ]}
        />
        <InTheCode
          title="sampling from the matrix"
          source="Notebook 1 · Section 4.6 (given code)"
          code={`def sample_from_matrix(P, max_len=300, seed=0):\n    g = torch.Generator().manual_seed(seed)\n    ix, out = stoi[END], []\n    for _ in range(max_len):\n        ix = torch.multinomial(P[ix], num_samples=1, generator=g).item()\n        if ix == stoi[END]:\n            break\n        out.append(itos[ix])\n    return "".join(out)`}
        >
          <div className="text-[12.5px] text-ink-2">The page uses its own random numbers, so its stories differ from the notebook’s for the same seed.</div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
