"use client";

import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { Button, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { matVec, matrix, normals } from "@/lib/math/random";
import { dot, ropeAt } from "@/lib/math/rope";
import { softmax } from "@/lib/math/sampling";

/**
 * Scene 1: attention without positions cannot see the order of the words. The query is the word "cat"; the bars
 * are its attention weights to every word. Shuffling moves the bars with the words, but never changes them.
 * With RoPE, the weights depend on the distance to "cat".
 */

const D = 8;
const WORDS = [
  { id: "the1", text: "the" },
  { id: "dog", text: "dog" },
  { id: "chased", text: "chased" },
  { id: "the2", text: "the" },
  { id: "cat", text: "cat" },
];
const QUERY = "cat";
const pct = (v: unknown) => `${((v as number) * 100).toFixed(1)}%`;

function seedOf(word: string) {
  let h = 2166136261;
  for (const c of word) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

const EMB: Record<string, number[]> = Object.fromEntries(WORDS.map((w) => [w.id, normals(D, seedOf(w.text))])); // same word -> same vector
const WQ = matrix(D, D, 101, 0.55);
const WK = matrix(D, D, 202, 0.55);

function weightsFor(order: string[], rope: boolean): Record<string, number> {
  const qPos = order.indexOf(QUERY);
  const q0 = matVec(WQ, EMB[QUERY]);
  const scores = order.map((id, pos) => {
    const k0 = matVec(WK, EMB[id]);
    const q = rope ? ropeAt(q0, qPos, 4) : q0; // theta = 4: five positions turn the pairs visibly
    const k = rope ? ropeAt(k0, pos, 4) : k0;
    return dot(q, k) / Math.sqrt(D);
  });
  const p = softmax(scores);
  return Object.fromEntries(order.map((id, i) => [id, p[i]]));
}

const STEPS: Step[] = [
  {
    id: "swap",
    do: (
      <>
        Click <b>Swap “dog” and the second “the”</b>, and watch the bar above “dog”.
      </>
    ),
    target: "swap",
    reveals: ["swap"],
    check: (e) => e.type === "swap",
    observe: (e) => (
      <>
        “dog” moved from position {String(e.from)} to {String(e.to)}, but its bar did not change: {pct(e.before)} before, {pct(e.after)} after.
      </>
    ),
  },
  {
    id: "shuffle",
    do: (
      <>
        Click <b>Shuffle</b> two or three times. Keep an eye on the two “the”.
      </>
    ),
    target: "shuffle",
    reveals: ["shuffle", "reset"],
    check: (_e, since) => since.filter((x) => x.type === "shuffle").length >= 2,
    observe: (e) => <>Wherever they stand, both “the” get exactly the same weight ({pct(e.the1)}). Attention cannot tell them apart.</>,
  },
  {
    id: "rope",
    do: (
      <>
        Switch on <b>With RoPE</b>, then click <b>Shuffle</b> again.
      </>
    ),
    target: "rope",
    reveals: ["rope"],
    check: (e) => e.type === "shuffle" && e.rope === true,
    observe: (e) => (
      <>
        Now the bars change with the order, and the two “the” differ ({pct(e.the1)} and {pct(e.the2)}): with RoPE, where a word stands matters.
      </>
    ),
  },
];

export function OrderBlind() {
  const guide = useGuide("rope-order", STEPS);
  const [order, setOrder] = useState(WORDS.map((w) => w.id));
  const [rope, setRope] = useState(false);
  const weights = useMemo(() => weightsFor(order, rope), [order, rope]);

  const swapDogThe = () => {
    const a = order.indexOf("dog");
    const b = order.indexOf("the2");
    const n = [...order];
    [n[a], n[b]] = [n[b], n[a]];
    setOrder(n);
    guide.report({ type: "swap", from: a, to: b, before: weights.dog, after: weightsFor(n, rope).dog });
  };
  const shuffle = () => {
    let n = [...order];
    for (let i = n.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [n[i], n[j]] = [n[j], n[i]];
    }
    if (n.join() === order.join()) n = [...n.slice(1), n[0]];
    setOrder(n);
    const w = weightsFor(n, rope);
    guide.report({ type: "shuffle", rope, the1: w.the1, the2: w.the2 });
  };

  const maxBar = 150;
  const sentence = order.map((id) => WORDS.find((w) => w.id === id)!.text).join(" ");

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="mb-4 flex min-h-[40px] flex-wrap items-center gap-3">
          <GuideTarget guide={guide} id="swap">
            <Button onClick={swapDogThe}>Swap “dog” and the second “the”</Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="shuffle">
            <Button onClick={shuffle}>Shuffle</Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="reset">
            <Button variant="ghost" onClick={() => setOrder(WORDS.map((w) => w.id))}>
              Reset
            </Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="rope" className="ml-auto px-1">
            <Toggle
              label="With RoPE"
              checked={rope}
              onChange={(v) => {
                setRope(v);
                guide.report({ type: "rope", on: v });
              }}
            />
          </GuideTarget>
        </div>

        <div className="mb-2 text-[14px] text-ink-2">
          How much attention the word <span className="role-q">“cat”</span> pays to each word:
        </div>
        <div className="grid grid-cols-5 gap-2 sm:gap-4">
          {order.map((id, pos) => {
            const w = WORDS.find((x) => x.id === id)!;
            const isQ = id === QUERY;
            const p = weights[id];
            return (
              <motion.div key={id} layout transition={{ type: "spring", stiffness: 380, damping: 32 }} className="flex flex-col items-center">
                <div className="mb-1 font-mono text-[11.5px] text-ink-3">position {pos}</div>
                <div className="relative flex w-full items-end justify-center" style={{ height: maxBar }}>
                  <motion.div
                    className="w-[60%] max-w-[54px] rounded-t-[4px]"
                    style={{ background: isQ ? "var(--q)" : "var(--k)" }}
                    animate={{ height: Math.max(2, p * maxBar * 1.6) }}
                    transition={{ type: "spring", stiffness: 260, damping: 30 }}
                  />
                  <motion.span
                    className="absolute font-mono text-[13px] tabular-nums text-ink"
                    animate={{ bottom: Math.max(2, p * maxBar * 1.6) + 4 }}
                    transition={{ type: "spring", stiffness: 260, damping: 30 }}
                  >
                    {(p * 100).toFixed(1)}%
                  </motion.span>
                </div>
                <div
                  className="mt-2 w-full rounded-lg border px-2 py-2 text-center text-[16px] font-medium"
                  style={{ borderColor: isQ ? "var(--q)" : "var(--border)", background: isQ ? "var(--q-soft)" : "var(--surface-2)", color: "var(--ink)" }}
                >
                  {w.text}
                </div>
              </motion.div>
            );
          })}
        </div>
        <div className="mt-4 border-t border-line pt-3 text-[14px] text-ink-2">
          The sentence now reads: <span className="text-ink">“{sentence}”</span>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--k)"), label: "attention weight from “cat” to that word (all bars add up to 100%)" },
            { sym: Sym.box("var(--q)"), label: "“cat” itself" },
            { sym: <span className="font-mono text-[11px]">pos</span>, label: "where the word stands" },
          ]}
        />
      </div>
    </GuidedLayout>
  );
}
