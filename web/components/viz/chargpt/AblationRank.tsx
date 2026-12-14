"use client";

import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "../LineChart";
import { InTheCode } from "../dedup/shared";
import { useCharGPT } from "./model";

/**
 * Scene 3 (Section 5.3, the reference ablations): order the seven variants by how much you expect them to hurt, then
 * see the validation bits per character of storybox/checks/nb2.py REFERENCE_ABLATIONS. The numbers stay hidden until
 * the student has ranked, as in the notebook.
 */

const s = (v: unknown) => String(v);
const PLAIN: Record<string, string> = {
  "no position embedding": "no position embedding (pos_emb removed)",
  "no residual connections": "no residual connections (x = f(x) instead of x + f(x))",
  "no layer normalisation": "no layer normalisation",
  "one head of size 256": "one head of size 256 instead of 8 heads of 32",
  "64 characters of context": "64 characters of context instead of 256",
  "2 layers": "2 layers instead of 6",
  float32: "float32 instead of mixed precision (fp16)",
};

const STEPS: Step[] = [
  {
    id: "rank",
    do: <>Order the list: the change you expect to hurt most at the top. Use the arrows (move at least two).</>,
    target: "list",
    check: (_e, since) => since.filter((x) => x.type === "move").length >= 2,
    observe: (e) => <>Your order, from worst to least harmful: {s(e.order)}.</>,
  },
  {
    id: "show",
    do: (
      <>
        Press <b>Show the results</b>.
      </>
    ),
    target: "show",
    check: (e) => e.type === "show",
    observe: (e) => (
      <>
        You put “{s(e.top)}” first; it is number {s(e.rank)} of 7. {s(e.close)} of your 7 places are at most one away from the real order.
      </>
    ),
  },
  {
    id: "fp32",
    do: (
      <>
        Click the row <b>float32</b>.
      </>
    ),
    target: "results",
    check: (e) => e.type === "row" && e.v === "float32",
    observe: (e) => (
      <>
        float32 computes the same model, only more slowly: in the same time it made {s(e.steps)} steps instead of {s(e.base)}. Its 0.09 bits are the
        price of fewer steps, not of a worse architecture. Mixed precision (Section 5.1) is a speed-up, and speed buys training.
      </>
    ),
  },
];

export function AblationRank() {
  const guide = useGuide("heads-ablate", STEPS);
  const { meta } = useCharGPT();
  const variants = (meta?.ablations ?? []).filter((x) => !x.variant.startsWith("baseline"));
  const [order, setOrder] = useState<string[] | null>(null);
  const [shown, setShown] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  if (!meta) return <p className="text-[13px] text-ink-3">Loading …</p>;
  const ord = order ?? variants.map((x) => x.variant);
  const base = meta.ablations.find((x) => x.variant === "baseline")!;
  const seed = meta.ablations.find((x) => x.variant.startsWith("baseline, second"));
  const truth = [...variants].sort((p, r) => r["bits/char"] - p["bits/char"]).map((x) => x.variant);

  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= ord.length) return;
    const nx = [...ord];
    [nx[i], nx[j]] = [nx[j], nx[i]];
    setOrder(nx);
    guide.report({ type: "move", order: nx.map((x, k) => `${k + 1}. ${x}`).join(", ") });
  };
  const show = () => {
    setShown(true);
    const close = ord.filter((x, i) => Math.abs(truth.indexOf(x) - i) <= 1).length;
    guide.report({ type: "show", top: ord[0], rank: truth.indexOf(ord[0]) + 1, close });
  };
  const max = 1.15;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="mb-2 text-[13px] text-ink-2">
          Validation bits per character after the same training time. Baseline: 6 layers, 8 heads, 256 characters of context.
        </div>
        <GuideTarget guide={guide} id={shown ? "results" : "list"} block className="p-1">
          <ol className="flex flex-col gap-1.5">
            {ord.map((v, i) => {
              const r = variants.find((x) => x.variant === v)!;
              const bpc = r["bits/char"];
              return (
                <li
                  key={v}
                  data-variant={v}
                  onClick={() => {
                    if (!shown) return;
                    setPicked(v);
                    guide.report({ type: "row", v, steps: r.steps.toLocaleString("en"), base: base.steps.toLocaleString("en") });
                  }}
                  className={`grid grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border px-2 py-1.5 text-[14px] ${shown ? "cursor-pointer" : ""}`}
                  style={{ borderColor: picked === v ? "var(--q)" : "var(--line)" }}
                >
                  <span className="text-center font-mono text-ink-3">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="text-ink">{PLAIN[v] ?? v}</div>
                    {shown && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <div className="relative h-3 min-w-[160px] flex-1 overflow-hidden rounded bg-surface-2">
                          <div className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.min(1, bpc / max) * 100}%`, background: bpc > max ? "var(--critical)" : "var(--k)" }} />
                          <div className="absolute inset-y-0 w-[2px] bg-[var(--ink)]" style={{ left: `${(base["bits/char"] / max) * 100}%` }} title="baseline" />
                        </div>
                        <span className="whitespace-nowrap font-mono text-[12.5px] tabular-nums text-ink-2">
                          {bpc.toFixed(3)} (+{(bpc - base["bits/char"]).toFixed(3)}) · real rank <b className="text-ink">{truth.indexOf(v) + 1}</b>
                        </span>
                      </div>
                    )}
                  </div>
                  {!shown && (
                    <span className="flex gap-1">
                      <Button variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} title={`move “${v}” up`}>
                        ↑
                      </Button>
                      <Button variant="ghost" onClick={() => move(i, 1)} disabled={i === ord.length - 1} title={`move “${v}” down`}>
                        ↓
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </GuideTarget>
        {!shown ? (
          guide.visible("show") && (
            <GuideTarget guide={guide} id="show" className="mt-3 p-1">
              <Button variant="primary" onClick={show}>
                Show the results
              </Button>
            </GuideTarget>
          )
        ) : (
          <p className="mt-3 text-[13.5px] text-ink-2">
            Baseline {base["bits/char"].toFixed(3)}
            {seed && <>, a second seed {seed["bits/char"].toFixed(3)}: differences below about 0.005 are noise.</>} Bars are cut at {max} bits; “no
            residual connections” reaches {variants.find((x) => x.variant.startsWith("no residual"))?.["bits/char"].toFixed(2)}.
          </p>
        )}
        <ReadKey
          items={[
            { sym: Sym.box("var(--k)"), label: "bits per character of the variant (lower is better)" },
            { sym: <span className="inline-block h-3 w-[2px] bg-[var(--ink)]" />, label: "the baseline" },
          ]}
        />
        <InTheCode
          title="where the numbers come from"
          source="storybox/checks/nb2.py · REFERENCE_ABLATIONS (shown by Section 5.3)"
          code={`# validation bits per character of scripts/train_char_gpt.py with the same time budget per variant\nREFERENCE_ABLATIONS = [\n    {"variant": "baseline", "bits/char": ${base["bits/char"]}, "steps": ${base.steps}},\n    ...\n]\nshow_table(check.REFERENCE_ABLATIONS, floatfmt=".3f")`}
        />
      </div>
    </GuidedLayout>
  );
}

/** The training curve of the model on this page (its log.jsonl). */
export function TrainingCurve() {
  const { meta } = useCharGPT();
  if (!meta) return null;
  return (
    <LineChart
      title="The model on this page: validation bits per character during training"
      series={[
        { id: "val", label: "validation", color: "var(--q)", points: meta.log.map((r) => ({ x: r.minutes, y: r.val })) },
        { id: "train", label: "training batch", color: "var(--k)", opacity: 0.5, points: meta.log.map((r) => ({ x: r.minutes, y: r.train })) },
      ]}
      height={220}
      xLabel="minutes"
      yLabel="bits per character"
      xDomain={[0, meta.minutes]}
      yDomain={[0.6, 2.5]}
      xFormat={(x) => x.toFixed(0)}
      yFormat={(y) => y.toFixed(2)}
      caption={`${meta.steps.toLocaleString("en")} steps in ${meta.minutes} minutes; final validation loss ${meta.val_bpc.toFixed(3)} bits per character.`}
    />
  );
}
