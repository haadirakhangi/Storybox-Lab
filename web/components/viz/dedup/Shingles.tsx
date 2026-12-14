"use client";

import { GuidedLayout, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { canonical, hash32, shingleTexts } from "@/lib/math/dedup";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { CopyPicker, InTheCode, Mini, STORY, VARIANT_IDS, variantText, type VariantId } from "./shared";

/**
 * Scene 2: the shingles (word 5-grams) of the original and of the copy as chips, shared ones highlighted, and the
 * Jaccard similarity as shared / all.
 */

const s = (v: unknown) => String(v);
const NAME_COUNT = canonical(STORY)
  .split(" ")
  .filter((w) => w === "max").length;

type Stats = { nA: number; nB: number; shared: number; onlyA: number; onlyB: number; j: string };

function stats(copy: string): Stats & { listA: string[]; listB: string[]; setA: Set<string>; setB: Set<string> } {
  const listA = [...new Set(shingleTexts(STORY))];
  const listB = [...new Set(shingleTexts(copy))];
  const setA = new Set(listA);
  const setB = new Set(listB);
  const shared = listA.filter((x) => setB.has(x)).length;
  const union = listA.length + listB.length - shared;
  return { listA, listB, setA, setB, nA: listA.length, nB: listB.length, shared, onlyA: listA.length - shared, onlyB: listB.length - shared, j: (shared / union).toFixed(2) };
}

const STEPS: Step[] = [
  {
    id: "sentence",
    do: (
      <>
        Click <b>A sentence added</b>.
      </>
    ),
    target: "copies",
    check: (e) => e.type === "variant" && e.v === "sentence",
    observe: (e) => (
      <>
        Only {s(e.onlyB)} new shingles appear, the ones that reach into the new sentence. All {s(e.nA)} shingles of the original are still there, so J ={" "}
        {s(e.j)}.
      </>
    ),
  },
  {
    id: "name",
    do: (
      <>
        Now click <b>One name changed</b>.
      </>
    ),
    target: "copies",
    check: (e) => e.type === "variant" && e.v === "name",
    observe: (e) => (
      <>
        “Max” appears {NAME_COUNT} times, and every shingle that contains it is lost: {s(e.onlyA)} of the {s(e.nA)} shingles of the original are gone. J
        drops to {s(e.j)}, although only {NAME_COUNT} words changed.
      </>
    ),
  },
  {
    id: "other",
    do: (
      <>
        Finally, click <b>Another story</b>.
      </>
    ),
    target: "copies",
    check: (e) => e.type === "variant" && e.v === "other",
    observe: () => <>Not a single shingle in common: J = 0. Two different stories almost never share five words in a row.</>,
  },
];

export function Shingles() {
  const guide = useGuide("dedup-shingles", STEPS);
  const [variant, setVariant] = useUrlState<VariantId>("e2", "same", parseChoice(VARIANT_IDS));
  const copy = variantText(variant);
  const st = stats(copy);

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <CopyPicker
          value={variant}
          guide={guide}
          onChange={(v) => {
            setVariant(v);
            const x = stats(variantText(v));
            guide.report({ type: "variant", v, nA: x.nA, nB: x.nB, shared: x.shared, onlyA: x.onlyA, onlyB: x.onlyB, j: x.j });
          }}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ChipList title={`The original: ${st.nA} shingles`} color="var(--q)" list={st.listA} other={st.setB} />
          <ChipList title={`The copy: ${st.nB} shingles`} color="var(--k)" list={st.listB} other={st.setA} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_1.4fr]">
          <Mini label="in both" value={st.shared} />
          <Mini label="only in the original" value={st.onlyA} />
          <Mini label="only in the copy" value={st.onlyB} />
          <Mini
            label="Jaccard similarity J"
            value={
              <span className="font-mono tabular-nums">
                {st.shared} / {st.shared + st.onlyA + st.onlyB} = {st.j}
              </span>
            }
            sub="in both ÷ in at least one"
          />
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--v-soft)", "var(--v)"), label: "a shingle both texts have" },
            { sym: Sym.box("var(--surface-2)", "var(--axis)"), label: "a shingle only this text has" },
            { sym: <span className="font-mono text-[11px] text-ink-3">once upon a time there</span>, label: "one shingle: five words in a row of the canonical text" },
          ]}
        />
        <InTheCode
          title="shingles and Jaccard"
          source="storybox/dedup.py · shingles (and jaccard from Section 6.3)"
          code={`words = canonical(text).split()\nfor i in range(len(words) - n + 1):          # n = 5\n    grams.append(" ".join(words[i:i + n]))\nhashes = [hash32(gram) for gram in grams]   # each shingle becomes one 32-bit number\nreturn np.unique(np.array(hashes, dtype=np.uint64))\n\n# jaccard(a, b)\nreturn len(np.intersect1d(a, b)) / len(np.union1d(a, b))`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            hash32(&quot;{st.listA[0]}&quot;) = {hash32(st.listA[0])} · jaccard = {st.j}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function ChipList({ title, color, list, other }: { title: string; color: string; list: string[]; other: Set<string> }) {
  return (
    <div className="min-w-0 rounded-xl border p-3" style={{ borderColor: `color-mix(in srgb, ${color} 40%, transparent)` }}>
      <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color }}>
        {title}
      </div>
      <div className="flex max-h-[260px] flex-wrap gap-1 overflow-y-auto">
        {list.map((x) => {
          const shared = other.has(x);
          return (
            <span
              key={x}
              title={`hash32 = ${hash32(x)}`}
              className="rounded border px-1.5 py-0.5 font-mono text-[11.5px] leading-snug"
              style={
                shared
                  ? { background: "var(--v-soft)", borderColor: "color-mix(in srgb, var(--v) 45%, transparent)", color: "var(--ink)" }
                  : { background: "var(--surface-2)", borderColor: "var(--axis)", color: "var(--ink-2)" }
              }
            >
              {x}
            </span>
          );
        })}
      </div>
    </div>
  );
}
