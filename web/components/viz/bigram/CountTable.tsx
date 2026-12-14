"use client";

import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Loading, Mini, ProbMap, RowBars, int, pct, shown, useCorpus, type Corpus } from "./shared";

/**
 * Scene 2 (Sections 3.1 and 4.4): the counted pairs as the notebook's heat map, log p(next | current) for the letters
 * and the space. Clicking a row shows what follows that character: its counts and probabilities.
 */

const s = (v: unknown) => String(v);

/** entropy of a row in bits, and 2^H: "as hard as choosing among n equally likely characters" */
function spread(p: ArrayLike<number>) {
  let h = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log2(p[i]);
  return { h, n: Math.pow(2, h) };
}

function rowInfo(c: Corpus, a: number) {
  const { V, P, N, chars } = c;
  const p = P.subarray(a * V, (a + 1) * V);
  let best = 0;
  for (let b = 1; b < V; b++) if (p[b] > p[best]) best = b;
  let total = 0;
  for (let b = 0; b < V; b++) total += N[a * V + b];
  const sp = spread(p);
  return { p, best, top: shown(chars[best]), ptop: pct(p[best]), total, n: sp.n.toFixed(1), h: sp.h.toFixed(2) };
}

const STEPS: Step[] = [
  {
    id: "q",
    do: (
      <>
        Click the row of <b>q</b> in the table.
      </>
    ),
    target: "map",
    check: (e) => e.type === "row" && e.c === "q",
    observe: (e) => (
      <>
        “{s(e.top)}” follows “q” {s(e.ntop)} times out of {s(e.total)}: a single dark cell. Knowing the current character fixes the next one. (The bar says {s(e.ptop)}, not
        100%, because the notebook adds α = 1 to every pair; Scene 5 shows why.)
      </>
    ),
  },
  {
    id: "space",
    do: (
      <>
        Click the row of the space, <b>␣</b> (the last row).
      </>
    ),
    target: "map",
    check: (e) => e.type === "row" && e.c === " ",
    observe: (e) => (
      <>
        After a space a new word starts: “{s(e.top)}” leads with {s(e.ptop)} (the, they, to …), but many letters are possible. The next character is as hard to guess as
        picking among about {s(e.n)} equally likely ones.
      </>
    ),
  },
  {
    id: "h",
    do: (
      <>
        Now click the row of <b>h</b>.
      </>
    ),
    target: "map",
    check: (e) => e.type === "row" && e.c === "h",
    observe: (e) => (
      <>
        “{s(e.top)}” with {s(e.ptop)} (the, he, she …): about {s(e.n)} equally likely choices. Some characters say a lot about what comes next, others little. A
        bigram model knows these rows, and nothing else.
      </>
    ),
  },
];

export function CountTable() {
  const corpus = useCorpus();
  const guide = useGuide("bg-counts", STEPS);
  const [rowC, setRowC] = useUrlState("b2", "t", (v) => (v.length === 1 ? v : undefined));
  if (!corpus || corpus === "missing") return <Loading corpus={corpus} />;
  const { V, chars, letters, N } = corpus;
  const a = Math.max(0, corpus.idx(rowC));
  const info = rowInfo(corpus, a);
  const counts = N.subarray(a * V, (a + 1) * V);

  const pick = (r: number) => {
    setRowC(chars[r]);
    const i = rowInfo(corpus, r);
    guide.report({ type: "row", c: chars[r], top: i.top, ptop: i.ptop, ntop: int(N[r * V + i.best]), total: int(i.total), n: i.n });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start gap-6">
          <GuideTarget guide={guide} id="map" className="p-1">
            <ProbMap P={corpus.P} V={V} chars={chars} letters={letters} row={a} onRow={pick} size={330} label="log p(next | current): rows are the current character" />
          </GuideTarget>
          <div className="min-w-[240px] flex-1">
            <div className="mb-2 text-[14px] text-ink-2">
              What follows <span className="rounded bg-surface-2 px-1.5 font-mono text-ink">{shown(chars[a])}</span> in the training stories
            </div>
            <RowBars p={info.p} chars={chars} counts={counts} k={8} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Mini label={`pairs that start with ${shown(chars[a])}`} value={int(info.total)} />
              <Mini label="like guessing among" value={info.n} sub={`equally likely characters (${info.h} bits)`} />
            </div>
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "dark: the pair is frequent; pale: it is rare (the colour is the logarithm of the probability)" },
            { sym: Sym.box("transparent", "var(--k)"), label: "the chosen row: the distribution of the next character" },
          ]}
        />
        <InTheCode
          title="the heat map of the notebook"
          source="Notebook 1 · Section 4.4 (given code)"
          code={`P = (N + 1.0) / (N + 1.0).sum(dim=1, keepdim=True)\nletters = [stoi[ch] for ch in "abcdefghijklmnopqrstuvwxyz "]\nplt.imshow(P[letters][:, letters].log(), cmap="Blues")`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            P[stoi[{JSON.stringify(chars[a])}]].max() = {info.p[info.best].toFixed(4)} at {JSON.stringify(chars[info.best])}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
