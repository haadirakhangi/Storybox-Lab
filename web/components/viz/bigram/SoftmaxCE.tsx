"use client";

import { useState } from "react";
import { Button, Slider, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { crossEntropy, naiveSoftmax32, softmax } from "@/lib/math/bigram";
import { InTheCode, Mini, pct } from "./shared";

/**
 * Scene 2 of the gradient-descent page (Section 6.1): a row of logits (the row of "q" of the weight matrix W, five of
 * its entries), its softmax and the cross-entropy against the character that came, "u". Adding a constant changes
 * nothing; the naive float32 softmax overflows above about 88, the max-subtracted one does not.
 */

const s = (v: unknown) => String(v);
const CANDS = ["u", "a", "i", "␣", "e"];
const TARGET = 0;

const STEPS: Step[] = [
  {
    id: "raise",
    do: (
      <>
        Raise the logit of <b>u</b> until p(u) is above 90%.
      </>
    ),
    target: "u",
    check: (e) => e.type === "logit" && (e.pu as number) >= 0.9 && e.naive === false,
    observe: (e) => (
      <>
        The loss fell from {s(e.start)} to {s(e.loss)} nats: −ln p(u). The other bars shrank, although you did not touch their logits: the softmax shares 100%
        among all of them.
      </>
    ),
  },
  {
    id: "shift",
    do: (
      <>
        Press <b>+5 to every logit</b>.
      </>
    ),
    target: "shift",
    reveals: ["shift"],
    check: (e) => e.type === "shift",
    observe: (e) => (
      <>
        Every logit went up by 5, and every probability stayed exactly the same (p(u) = {s(e.puS)}). The softmax only sees the differences between logits.
      </>
    ),
  },
  {
    id: "overflow",
    do: (
      <>
        Switch on <b>naive float32</b>, then press <b>u = 100</b>.
      </>
    ),
    target: "naive",
    reveals: ["naive", "hundred"],
    check: (e) => e.type === "hundred" && e.naive === true,
    observe: () => (
      <>
        e^100 does not fit into a float32 (the largest is about 3.4 · 10³⁸ ≈ e^88.7). It becomes ∞, and ∞ / ∞ is NaN: the loss is NaN, and so would be every
        gradient after it.
      </>
    ),
  },
  {
    id: "stable",
    do: (
      <>
        Switch <b>naive float32</b> off again.
      </>
    ),
    target: "naive",
    check: (e) => e.type === "naive" && e.naive === false && (e.max as number) > 88,
    observe: (e) => (
      <>
        Subtract the largest logit first: e^(100 − 100) = 1, and every other term is small. p(u) = {s(e.puS)}, loss {s(e.loss)}. The same identity is inside
        F.cross_entropy.
      </>
    ),
  },
];

export function SoftmaxCE() {
  const guide = useGuide("gd-softmax", STEPS);
  const [z, setZ] = useState<number[]>([0, 0, 0, 0, 0]);
  const [naive, setNaive] = useState(false);
  const p = naive ? naiveSoftmax32(z) : softmax(z);
  const loss = naive ? -Math.log(p[TARGET]) : crossEntropy(z, TARGET);
  const start = crossEntropy([0, 0, 0, 0, 0], TARGET).toFixed(2);

  const report = (type: string, nz: number[], nv: boolean) => {
    const np = nv ? naiveSoftmax32(nz) : softmax(nz);
    const l = nv ? -Math.log(np[TARGET]) : crossEntropy(nz, TARGET);
    guide.report({ type, naive: nv, pu: np[TARGET], puS: Number.isNaN(np[TARGET]) ? "NaN" : pct(np[TARGET]), loss: Number.isNaN(l) ? "NaN" : l.toFixed(3), start, max: Math.max(...nz) });
  };
  const set = (i: number, v: number) => {
    const nz = z.map((x, j) => (j === i ? v : x));
    setZ(nz);
    report("logit", nz, naive);
  };
  const fmtP = (v: number) => (Number.isNaN(v) ? "NaN" : pct(v));

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="mb-3 text-[14px] text-ink-2">
          The row of <span className="rounded bg-surface-2 px-1 font-mono text-ink">q</span> in W, five of its logits. The character that actually came next:{" "}
          <span className="rounded bg-surface-2 px-1 font-mono text-ink">u</span>.
        </div>
        <div className="grid gap-x-6 gap-y-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-2">
            {CANDS.map((c, i) => {
              const sl = (
                <Slider
                  label={
                    <>
                      logit of <span className="font-mono">{c}</span>
                    </>
                  }
                  value={Math.min(12, z[i])}
                  min={-6}
                  max={12}
                  step={0.1}
                  format={() => (Math.abs(z[i]) >= 100 ? z[i].toFixed(0) : z[i].toFixed(1))}
                  onChange={(v) => set(i, v)}
                  color={i === TARGET ? "var(--v)" : "var(--q)"}
                />
              );
              return i === TARGET ? (
                <GuideTarget key={c} guide={guide} id="u" block className="px-1">
                  {sl}
                </GuideTarget>
              ) : (
                <div key={c} className="px-1">
                  {sl}
                </div>
              );
            })}
          </div>
          <div>
            <div className="mb-1 text-[13px] text-ink-3">probabilities: softmax of the logits</div>
            <div className="grid grid-cols-[1.8em_minmax(0,1fr)_4.5em] items-center gap-x-2 gap-y-2 text-[13px]">
              {CANDS.map((c, i) => (
                <div key={c} className="contents">
                  <div className={`rounded text-center font-mono ${i === TARGET ? "ring-2 ring-[var(--v)]" : ""}`}>{c}</div>
                  <div className="h-4 overflow-hidden rounded bg-surface-2">
                    <div
                      className="h-full rounded transition-[width] duration-200"
                      style={{ width: `${Number.isNaN(p[i]) ? 0 : p[i] * 100}%`, background: i === TARGET ? "var(--v)" : "var(--q)" }}
                    />
                  </div>
                  <div className={`text-right font-mono tabular-nums ${Number.isNaN(p[i]) ? "text-[var(--critical)]" : "text-ink-2"}`}>{fmtP(p[i])}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Mini
                label="loss: −ln p(u)"
                value={Number.isNaN(loss) ? "NaN" : `${loss.toFixed(3)} nats`}
                sub={Number.isNaN(loss) ? "not a number" : `= ${(loss / Math.LN2).toFixed(3)} bits`}
                tone={Number.isNaN(loss) ? "bad" : undefined}
              />
              <Mini label="sum of the probabilities" value={Number.isNaN(p[0]) ? "NaN" : "100%"} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <GuideTarget guide={guide} id="shift">
                <Button
                  onClick={() => {
                    const nz = z.map((x) => x + 5);
                    setZ(nz);
                    report("shift", nz, naive);
                  }}
                >
                  +5 to every logit
                </Button>
              </GuideTarget>
              <GuideTarget guide={guide} id="hundred">
                <Button
                  onClick={() => {
                    const nz = z.map((x, j) => (j === TARGET ? 100 : x));
                    setZ(nz);
                    report("hundred", nz, naive);
                  }}
                >
                  u = 100
                </Button>
              </GuideTarget>
              <Button
                variant="ghost"
                onClick={() => {
                  setZ([0, 0, 0, 0, 0]);
                  report("reset", [0, 0, 0, 0, 0], naive);
                }}
              >
                all to 0
              </Button>
            </div>
            <GuideTarget guide={guide} id="naive" className="mt-2 px-1">
              <Toggle
                label="naive float32: e^z / Σ e^z, without subtracting the largest logit"
                checked={naive}
                onChange={(on) => {
                  setNaive(on);
                  report("naive", z, on);
                }}
                color="var(--critical)"
              />
            </GuideTarget>
          </div>
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "the character that came: the loss is −ln of its probability" },
            { sym: Sym.box("var(--q)"), label: "the other candidates (the real row has all 82 characters)" },
          ]}
        />
        <InTheCode
          title="the hint of the notebook"
          source="Notebook 1 · Section 6, “What you need to know”"
          code={`p(b | a) = exp(W[a, b]) / Σ_b' exp(W[a, b'])                 # softmax of the row of a\nloss    = mean of −ln p(next character)                     # cross-entropy, in nats\nlog softmax(z)_i = z_i − m − log Σ_j exp(z_j − m),  m = max_j z_j   # no overflow`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            m = {Math.max(...z).toFixed(1)}; −ln p(u) = {Number.isNaN(loss) ? "nan" : loss.toFixed(4)}
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
