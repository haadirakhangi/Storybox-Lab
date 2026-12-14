"use client";

import { useMemo, useState } from "react";
import { Button, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { NOTEBOOK_HASHER, agreement, hash32, hashOne, jaccard, randomHasher, shingleTexts, shingles, signature } from "@/lib/math/dedup";
import { parseChoice, parseNum, useUrlState } from "@/lib/state/useUrlState";
import { CopyPicker, InTheCode, Mini, STORY, VARIANT_IDS, variantText, type VariantId } from "./shared";

/**
 * Scene 3: MinHash. One hash function at a time: all shingles of both texts ranked by their hash value; the two
 * minima are equal exactly when the overall smallest one is a shared shingle. Then all 128 entries of the signature,
 * the share of equal entries against the true Jaccard similarity, and new random hash functions.
 */

const s = (v: unknown) => String(v);
const fmt = (v: number) => v.toLocaleString("en").replace(/,/g, " ");

const STEPS: Step[] = [
  {
    id: "fns",
    do: (
      <>
        Move the slider <b>hash function</b> and look at at least four of them. Watch the top of the list.
      </>
    ),
    target: "fn",
    check: (_e, since) => new Set(since.filter((x) => x.type === "fn").map((x) => x.i)).size >= 4,
    observe: (e) => {
      const seen = new Map<unknown, boolean>();
      for (const x of (e.since as { type: string; i: unknown; equal: boolean }[]) ?? []) if (x.type === "fn") seen.set(x.i, x.equal);
      const eq = [...seen.values()].filter(Boolean).length;
      return (
        <>
          Of the {seen.size} hash functions you looked at, {eq} gave equal minima. They are equal exactly when the smallest value of all belongs to a
          shingle that both texts have. Each hash function puts the shingles in a new random order.
        </>
      );
    },
  },
  {
    id: "draw",
    do: (
      <>
        Click <b>Draw 128 new hash functions</b> three times.
      </>
    ),
    target: "draw",
    reveals: ["draw"],
    check: (_e, since) => since.filter((x) => x.type === "draw").length >= 3,
    observe: (e) => (
      <>
        The estimates were {s(e.history)}, around the true J = {s(e.j)}. With 128 hash functions they are typically within ±{s(e.sd)} of it (one
        standard deviation, √(J(1−J)/128)).
      </>
    ),
  },
  {
    id: "other",
    do: (
      <>
        Now compare with another copy: click <b>A sentence added</b>.
      </>
    ),
    target: "copies",
    check: (e) => e.type === "variant" && e.v === "sentence",
    observe: (e) => (
      <>
        Now {s(e.eq)} of the 128 entries agree: the estimate is {s(e.est)}, the true J is {s(e.j)}. The share of equal entries follows the similarity, so
        128 numbers per document are enough to compare documents.
      </>
    ),
  },
];

export function MinHashDemo() {
  const guide = useGuide("dedup-minhash", STEPS);
  const [variant, setVariant] = useUrlState<VariantId>("e3", "name", parseChoice(VARIANT_IDS));
  const [fn, setFn] = useUrlState("fn", 0, parseNum(0, 127));
  const [seed, setSeed] = useState(0); // 0 = the notebook's hash functions
  const [history, setHistory] = useState<number[]>([]);

  const copy = variantText(variant);
  const hasher = useMemo(() => (seed === 0 ? NOTEBOOK_HASHER : randomHasher(seed)), [seed]);
  const shA = useMemo(() => shingles(STORY), []);
  const shB = useMemo(() => shingles(copy), [copy]);
  const textOf = useMemo(() => {
    const m = new Map<number, string>();
    for (const t of [...shingleTexts(STORY), ...shingleTexts(copy)]) m.set(hash32(t), t);
    return m;
  }, [copy]);
  const sigA = useMemo(() => signature(hasher, shA), [hasher, shA]);
  const sigB = useMemo(() => signature(hasher, shB), [hasher, shB]);
  const j = jaccard(shA, shB);
  const est = agreement(sigA, sigB);
  const eq = Math.round(est * 128);
  const sd = Math.sqrt((j * (1 - j)) / 128);

  // one hash function: the shingles of both texts ranked by their hash value
  const inA = new Set(shA);
  const inB = new Set(shB);
  const ranked = [...new Set([...shA, ...shB])].map((x) => ({ x, v: hashOne(hasher, fn, x) })).sort((p, q) => p.v - q.v);
  const minA = ranked.find((r) => inA.has(r.x))!;
  const minB = ranked.find((r) => inB.has(r.x))!;
  const equal = minA.v === minB.v;
  const top = ranked.slice(0, 6);
  if (!top.includes(minA)) top.push(minA);
  if (!top.includes(minB)) top.push(minB);

  const report = (v: VariantId) => {
    const b = shingles(variantText(v));
    const sb = signature(hasher, b);
    const e = agreement(sigA, sb);
    guide.report({ type: "variant", v, eq: Math.round(e * 128), est: e.toFixed(2), j: jaccard(shA, b).toFixed(2) });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <CopyPicker
          value={variant}
          guide={guide}
          only={["name", "sentence", "other"]}
          onChange={(v) => {
            setVariant(v);
            setHistory([]);
            report(v);
          }}
        />

        <div className="mt-5 grid gap-6">
          {/* one hash function */}
          <div className="min-w-0">
            <div className="mb-2 text-[14.5px] font-semibold text-ink">1 · One hash function</div>
            <GuideTarget guide={guide} id="fn" block className="p-1">
              <Slider
                label="hash function"
                value={fn}
                min={0}
                max={127}
                format={(v) => `number ${v}`}
                onChange={(v) => {
                  setFn(v);
                  const r = [...new Set([...shA, ...shB])].map((x) => ({ x, v: hashOne(hasher, v, x) })).sort((p, q) => p.v - q.v);
                  const a = r.find((z) => inA.has(z.x))!;
                  const b = r.find((z) => inB.has(z.x))!;
                  guide.report({ type: "fn", i: v, equal: a.v === b.v });
                }}
              />
            </GuideTarget>
            <div className="mt-2 overflow-hidden rounded-xl border border-line">
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 bg-surface-2 px-3 py-1.5 text-[11.5px] font-medium uppercase tracking-wide text-ink-3">
                <span>shingles, smallest hash first</span>
                <span className="text-right">h(x)</span>
                <span style={{ color: "var(--q)" }}>orig.</span>
                <span style={{ color: "var(--k)" }}>copy</span>
              </div>
              {top.map((r, i) => {
                const isMinA = r === minA;
                const isMinB = r === minB;
                return (
                  <div
                    key={r.x}
                    className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 border-t border-line px-3 py-1 text-[12.5px]"
                    style={isMinA || isMinB ? { background: equal ? "var(--v-soft)" : "var(--surface-2)" } : undefined}
                  >
                    <span className="truncate font-mono text-ink">
                      {i === 6 && !ranked.slice(0, 6).includes(r) ? "… " : ""}
                      {textOf.get(r.x)}
                    </span>
                    <span className="text-right font-mono tabular-nums text-ink-2">{fmt(r.v)}</span>
                    <Mark on={inA.has(r.x)} min={isMinA} color="var(--q)" />
                    <Mark on={inB.has(r.x)} min={isMinB} color="var(--k)" />
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[14px] text-ink" aria-live="polite">
              Minimum of the original: <b className="font-mono">{fmt(minA.v)}</b> · of the copy: <b className="font-mono">{fmt(minB.v)}</b> →{" "}
              <b style={{ color: equal ? "var(--good)" : "var(--critical)" }}>{equal ? "equal" : "different"}</b>
            </p>
          </div>

          {/* all 128 */}
          <div className="min-w-0">
            <div className="mb-2 text-[14.5px] font-semibold text-ink">2 · All 128: the two signatures compared</div>
            <div className="grid max-w-[440px] grid-cols-16 gap-[3px]" role="img" aria-label={`${eq} of 128 signature entries are equal`}>
              {sigA.map((a, i) => (
                <button
                  key={i}
                  onClick={() => setFn(i)}
                  title={`hash function ${i}: ${a === sigB[i] ? "equal" : "different"}`}
                  className="aspect-square rounded-[3px]"
                  style={{
                    background: a === sigB[i] ? "var(--v)" : "var(--grid)",
                    outline: i === fn ? "2px solid var(--ink)" : undefined,
                    outlineOffset: 1,
                  }}
                />
              ))}
            </div>
            <div className="mt-3 grid max-w-[440px] grid-cols-2 gap-2">
              <Mini label="equal entries" value={`${eq} of 128 = ${est.toFixed(2)}`} sub="the MinHash estimate" />
              <Mini label="true Jaccard similarity" value={j.toFixed(2)} sub="from all shingles (scene 2)" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <GuideTarget guide={guide} id="draw">
                <Button
                  onClick={() => {
                    const next = seed + 1;
                    const h = randomHasher(next);
                    const e = agreement(signature(h, shA), signature(h, shB));
                    const hist = [...history, e];
                    setSeed(next);
                    setHistory(hist);
                    guide.report({ type: "draw", history: hist.map((x) => x.toFixed(2)).join(", "), j: j.toFixed(2), sd: sd.toFixed(3) });
                  }}
                >
                  Draw 128 new hash functions
                </Button>
              </GuideTarget>
              {seed !== 0 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSeed(0);
                    setHistory([]);
                  }}
                >
                  back to the notebook’s
                </Button>
              )}
            </div>
            {history.length > 0 && <Estimates history={history} j={j} sd={sd} />}
          </div>
        </div>

        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "this hash function gives both texts the same minimum" },
            { sym: Sym.box("var(--grid)"), label: "different minima" },
            { sym: <span className="text-[12px] font-semibold" style={{ color: "var(--q)" }}>●</span>, label: "the shingle is in the text; ringed: its minimum" },
          ]}
        />
        <InTheCode
          title="MinHasher.signature"
          source="storybox/dedup.py · MinHasher.signature"
          code={`x = shingle_hashes.astype(np.uint64)[None, :]  # a column per shingle\na = self.a[:, None]                            # a row per hash function\nb = self.b[:, None]\nvalues = (a * x + b) >> np.uint64(32)          # h_i(x) for every i and x\nreturn values.min(axis=1).astype(np.uint32)    # the minimum over the shingles`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            signature(original)[{fn}] = {sigA[fn]} · signature(copy)[{fn}] = {sigB[fn]} · (sig_a == sig_b).mean() = {est.toFixed(4)}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function Mark({ on, min, color }: { on: boolean; min: boolean; color: string }) {
  if (!on) return <span className="w-[26px] text-center text-ink-3">·</span>;
  return (
    <span
      className="mx-auto inline-flex h-[18px] w-[18px] items-center justify-center rounded-full"
      style={{ boxShadow: min ? `0 0 0 2px ${color}` : undefined }}
      aria-label={min ? "the minimum of this text" : "in this text"}
    >
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
    </span>
  );
}

/** The estimates drawn so far on a 0–1 line, with the true value. */
function Estimates({ history, j, sd }: { history: number[]; j: number; sd: number }) {
  const W = 300;
  const x = (v: number) => 10 + v * (W - 20);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} 46`} className="w-full max-w-[360px]" role="img" aria-label={`estimates ${history.map((h) => h.toFixed(2)).join(", ")}, true value ${j.toFixed(2)}`}>
        <rect x={x(Math.max(0, j - sd))} y={10} width={x(Math.min(1, j + sd)) - x(Math.max(0, j - sd))} height={16} fill="var(--v-soft)" />
        <line x1={10} x2={W - 10} y1={18} y2={18} stroke="var(--axis)" />
        <line x1={x(j)} x2={x(j)} y1={6} y2={30} stroke="var(--ink)" strokeWidth={2} />
        {history.map((h, i) => (
          <circle key={i} cx={x(h)} cy={18} r={4} fill="var(--k)" opacity={0.75} />
        ))}
        {[0, 0.5, 1].map((t) => (
          <text key={t} x={x(t)} y={43} fontSize={10} textAnchor="middle" fill="var(--ink-3)">
            {t}
          </text>
        ))}
      </svg>
      <div className="text-[12.5px] text-ink-3">dots: your estimates · line: the true J · band: ± one standard deviation</div>
    </div>
  );
}
