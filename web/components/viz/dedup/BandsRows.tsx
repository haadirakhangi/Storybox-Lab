"use client";

import { useMemo } from "react";
import { GuidedLayout, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { NOTEBOOK_HASHER, bandMatches, jaccard, lshProb, shingles, signature } from "@/lib/math/dedup";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { BandsRowsControls, CopyPicker, PRESETS, InTheCode, Mini, STORY, VARIANT_IDS, useBandsRows, variantText, type VariantId } from "./shared";

/**
 * Scene 4 (the notebook's Section 6.4, fully interactive): choose bands and rows. The S-curve P(candidate | J) with
 * the notebook's two targets, and the two signatures of the story and its copy cut into bands.
 */

const s = (v: unknown) => String(v);
const p3 = (v: number) => (v > 0.9995 && v < 1 ? ">0.999" : v.toFixed(3));
const passes = (b: number, r: number) => lshProb(0.8, b, r) > 0.9 && lshProb(0.4, b, r) < 0.02;

const STEPS: Step[] = [
  {
    id: "many",
    do: (
      <>
        Click the setting <b>64 × 2</b>: many bands of only 2 rows.
      </>
    ),
    target: "presets",
    check: (e) => e.type === "br" && e.b === 64 && e.r === 2,
    observe: (e) => (
      <>
        Now even a pair with J = 0.4 becomes a candidate with probability {s(e.p4)}. Almost every pair of stories that share a few phrases has to be
        checked: lots of extra work.
      </>
    ),
  },
  {
    id: "few",
    do: (
      <>
        Now click <b>4 × 32</b>: few bands of 32 rows.
      </>
    ),
    target: "presets",
    check: (e) => e.type === "br" && e.b === 4 && e.r === 32,
    observe: (e) => (
      <>
        Now a pair with J = 0.8, a clear near duplicate, becomes a candidate with probability {s(e.p8)} only. Most real duplicates would stay in the
        corpus.
      </>
    ),
  },
  {
    id: "find",
    do: <>Use the sliders to find bands and rows that pass both red marks: above 0.9 at J = 0.8 and below 0.02 at J = 0.4.</>,
    target: "sliders",
    check: (e) => e.type === "br" && e.pass === true,
    observe: (e) => (
      <>
        b = {s(e.b)}, r = {s(e.r)}: P(0.8) = {s(e.p8)}, P(0.4) = {s(e.p4)}. The steep part of the curve sits near (1/b)<sup>1/r</sup> = {s(e.knee)}. More
        rows move it to the right (pairs must be more similar), more bands move it to the left.
      </>
    ),
  },
];

export function BandsRows() {
  const guide = useGuide("dedup-lsh", STEPS);
  const { b, r } = useBandsRows();
  const [variant, setVariant] = useUrlState<VariantId>("e4", "name", parseChoice(VARIANT_IDS));
  const copy = variantText(variant);
  const shA = useMemo(() => shingles(STORY), []);
  const shB = useMemo(() => shingles(copy), [copy]);
  const sigA = useMemo(() => signature(NOTEBOOK_HASHER, shA), [shA]);
  const sigB = useMemo(() => signature(NOTEBOOK_HASHER, shB), [shB]);
  const j = jaccard(shA, shB);
  const matches = bandMatches(sigA, sigB, b, r);
  const nMatch = matches.filter(Boolean).length;
  const p8 = lshProb(0.8, b, r);
  const p4 = lshProb(0.4, b, r);
  const knee = Math.pow(1 / b, 1 / r);

  const curve = Array.from({ length: 101 }, (_, i) => ({ x: i / 100, y: lshProb(i / 100, b, r) }));

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <BandsRowsControls
          guide={guide}
          presets={PRESETS.filter((p) => !(p.b === 16 && p.r === 8))}
          onChange={(n) =>
            guide.report({
              type: "br",
              b: n.b,
              r: n.r,
              pass: passes(n.b, n.r),
              p8: p3(lshProb(0.8, n.b, n.r)),
              p4: p3(lshProb(0.4, n.b, n.r)),
              knee: Math.pow(1 / n.b, 1 / n.r).toFixed(2),
            })
          }
        />
        <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <LineChart
              title="Probability that a pair becomes a candidate"
              series={[
                { id: "curve", label: `b = ${b}, r = ${r}`, color: "var(--q)", width: 2.6, points: curve },
                {
                  id: "targets",
                  label: "the notebook’s targets",
                  color: "var(--critical)",
                  mode: "markers",
                  marker: "cross",
                  points: [
                    { x: 0.4, y: 0.02 },
                    { x: 0.8, y: 0.9 },
                  ],
                },
              ]}
              height={260}
              xLabel="Jaccard similarity J of the pair"
              yLabel="P(candidate)"
              xDomain={[0, 1]}
              yDomain={[0, 1]}
              xFormat={(v) => v.toFixed(1)}
              yFormat={(v) => v.toFixed(1)}
              vlines={[{ x: j, label: `this pair: J = ${j.toFixed(2)}` }]}
              showTableToggle={false}
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Mini label="J = 0.8 (needs > 0.9)" value={p3(p8)} tone={p8 > 0.9 ? "good" : "bad"} sub={p8 > 0.9 ? "near duplicates are found" : "too many are missed"} />
              <Mini label="J = 0.4 (needs < 0.02)" value={p3(p4)} tone={p4 < 0.02 ? "good" : "bad"} sub={p4 < 0.02 ? "few needless checks" : "too many needless checks"} />
            </div>
            <p className="mt-2 text-[13px] text-ink-3">
              The curve is steepest near J = (1/b)<sup>1/r</sup> = {knee.toFixed(2)}.
            </p>
          </div>
          <div className="min-w-0">
            <div className="mb-1 text-[14.5px] font-semibold text-ink">The two signatures, cut into {b} bands of {r} rows</div>
            <CopyPicker value={variant} guide={guide} only={["name", "sentence", "other"]} onChange={setVariant} />
            <div className="mt-2 flex flex-wrap gap-1.5" role="img" aria-label={`${nMatch} of ${b} bands match`}>
              {matches.map((m, band) => (
                <div
                  key={band}
                  className="flex flex-wrap gap-[2px] rounded-[4px] p-[3px]"
                  style={{ outline: m ? "2px solid var(--v)" : "1px solid var(--border)", maxWidth: r > 8 ? 8 * 11 + 6 : undefined }}
                  title={`band ${band + 1}: ${m ? "all rows equal" : "differs"}`}
                >
                  {Array.from({ length: r }, (_, k) => {
                    const i = band * r + k;
                    return <span key={k} className="h-[9px] w-[9px] rounded-[2px]" style={{ background: sigA[i] === sigB[i] ? "var(--v)" : "var(--grid)" }} />;
                  })}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[14.5px] text-ink" aria-live="polite">
              {nMatch > 0 ? (
                <>
                  <b style={{ color: "var(--good)" }}>
                    {nMatch} of {b} bands
                  </b>{" "}
                  agree in every row: the two texts land in the same bucket, so they are a <b>candidate pair</b> and get checked.
                </>
              ) : (
                <>
                  <b style={{ color: "var(--critical)" }}>No band</b> agrees in every row: the two texts are never compared.
                </>
              )}
            </p>
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.arrow("var(--q)"), label: "1 − (1 − Jʳ)ᵇ: the chance that at least one band agrees completely" },
            { sym: <span className="font-bold text-[13px]" style={{ color: "var(--critical)" }}>×</span>, label: "the two targets of the notebook’s task" },
            { sym: Sym.box("var(--v)"), label: "an equal signature entry; ringed band: all its rows equal" },
          ]}
        />
        <InTheCode
          title="lsh_candidate_prob and lsh_candidates"
          source="storybox/dedup.py"
          code={`def lsh_candidate_prob(s, bands, rows):\n    return 1.0 - (1.0 - np.asarray(s) ** rows) ** bands\n\n# lsh_candidates: one dictionary of buckets per band\nchunk = signatures[:, band * rows:(band + 1) * rows]\nfor i, row in enumerate(chunk):\n    buckets[row.tobytes()].append(i)   # same band content -> same bucket`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            lsh_candidate_prob(0.8, {b}, {r}) = {p8.toFixed(4)} · lsh_candidate_prob(0.4, {b}, {r}) = {p4.toFixed(4)}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
