"use client";

import { useState } from "react";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { canonical, exactHash } from "@/lib/math/dedup";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { CopyPicker, InTheCode, STORY, VARIANT_IDS, variantText, wordsChanged, type VariantId } from "./shared";

/**
 * Scene 1: exact deduplication. The original story and an editable copy, each with its canonical form and its
 * exact_hash. Capitals and punctuation disappear in the canonical form; one changed word gives a new hash.
 */

const s = (v: unknown) => String(v);

const STEPS: Step[] = [
  {
    id: "case",
    do: (
      <>
        Click <b>Capitals, no commas</b>.
      </>
    ),
    target: "copies",
    check: (e) => e.type === "variant" && e.v === "case",
    observe: () => (
      <>The copy looks different, but its canonical form is identical, and so is its hash. Exact deduplication removes this copy.</>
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
        Only {s(e.changed)} of {s(e.words)} words differ, but the hash is completely different. Exact deduplication keeps both copies.
      </>
    ),
  },
  {
    id: "type",
    do: <>Change one word of the copy yourself: type in the box.</>,
    target: "copy",
    check: (e) => e.type === "typed" && e.same === false && Number(e.changed) >= 1,
    observe: () => (
      <>
        Any change that survives the canonical form gives a new hash. A hash can only say “identical” or “different”, never “almost the same”. For
        that we need a way to measure how similar two texts are: the next scene.
      </>
    ),
  },
];

export function ExactDup() {
  const guide = useGuide("dedup-exact", STEPS);
  const [variant, setVariant] = useUrlState<VariantId>("e1", "same", parseChoice(VARIANT_IDS));
  const [custom, setCustom] = useState<string | null>(null);
  const copy = custom ?? variantText(variant);
  const hA = exactHash(STORY);
  const hB = exactHash(copy);
  const same = hA === hB;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <CopyPicker
          value={custom === null ? variant : ""}
          guide={guide}
          only={["same", "case", "name", "sentence"]}
          onChange={(v) => {
            setVariant(v);
            setCustom(null);
            guide.report({ type: "variant", v, changed: wordsChanged(STORY, variantText(v)), words: canonical(STORY).split(" ").length });
          }}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Side title="The original" color="var(--q)" text={STORY} hash={hA} />
          <Side
            title="The copy (you can edit it)"
            color="var(--k)"
            hash={hB}
            text={copy}
            editor={
              <GuideTarget guide={guide} id="copy" block>
                <textarea
                  aria-label="the copy"
                  value={copy}
                  onChange={(ev) => {
                    const t = ev.target.value;
                    setCustom(t);
                    guide.report({ type: "typed", same: exactHash(t) === hA, changed: wordsChanged(STORY, t) });
                  }}
                  rows={8}
                  className="sb-focus w-full resize-y rounded-lg border border-line bg-surface-2 px-3 py-2 text-[14.5px] leading-relaxed text-ink"
                />
              </GuideTarget>
            }
          />
        </div>
        <div
          className="mt-4 rounded-xl border px-4 py-3 text-[15.5px] font-medium"
          style={{
            borderColor: same ? "color-mix(in srgb, var(--good-mark) 50%, transparent)" : "var(--border)",
            background: same ? "color-mix(in srgb, var(--good-mark) 10%, var(--surface))" : "var(--surface-2)",
          }}
          aria-live="polite"
        >
          {same ? "Same hash: the copy is an exact duplicate and is removed." : "Different hashes: both texts are kept, even if they are almost the same."}
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q-soft)", "var(--q)"), label: "the original story" },
            { sym: Sym.box("var(--k-soft)", "var(--k)"), label: "the copy" },
            { sym: <span className="font-mono text-[11px] text-ink-3">a1b2…</span>, label: "the hash: 32 hex digits computed from the canonical form" },
          ]}
        />
        <InTheCode
          title="canonical and exact_hash"
          source="storybox/dedup.py"
          code={`def canonical(text):\n    lowered = text.lower()\n    words_only = _NON_WORD.sub(" ", lowered)   # not a-z, 0-9 or a space -> a space\n    return _WS.sub(" ", words_only).strip()   # runs of spaces -> one space\n\ndef exact_hash(text):\n    return hashlib.md5(canonical(text).encode()).hexdigest()`}
        >
          <div className="font-mono text-[12.5px] leading-relaxed text-ink-2">
            exact_hash(original) = {hA}
            <br />
            exact_hash(copy)&nbsp;&nbsp;&nbsp;&nbsp; = {hB}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function Side({ title, color, text, hash, editor }: { title: string; color: string; text: string; hash: string; editor?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border p-3" style={{ borderColor: `color-mix(in srgb, ${color} 40%, transparent)` }}>
      <div className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color }}>
        {title}
      </div>
      {editor ?? <p className="rounded-lg bg-surface-2 px-3 py-2 text-[14.5px] leading-relaxed text-ink">{text}</p>}
      <div className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">canonical form</div>
      <p className="mt-0.5 font-mono text-[12.5px] leading-relaxed text-ink-2">{canonical(text) || "(empty)"}</p>
      <div className="mt-3 text-[12px] font-medium uppercase tracking-wide text-ink-3">exact_hash</div>
      <p className="mt-0.5 break-all font-mono text-[13px] font-semibold" style={{ color }}>
        {hash}
      </p>
    </div>
  );
}
