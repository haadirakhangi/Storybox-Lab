"use client";

import { useEffect, useMemo, useState } from "react";
import { Segmented, StatTile } from "@/components/ui/controls";
import { GuideTarget, TryThis, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart, type Series } from "@/components/viz/LineChart";
import {
  MEMORY_OPTIONS,
  NOISE_OPTIONS,
  QUALITY_OPTIONS,
  SPEED_OPTIONS,
  VARIANTS,
  fmtDuration,
  fmtTokens,
  noiseOutcome,
  qualityOutcome,
  ratioOutcome,
  sameThreshold,
  verdict,
  type RunData,
  type Variant,
} from "@/lib/runs";
import { usePrediction } from "@/lib/state/predictions";
import { parseChoice, useUrlState } from "@/lib/state/useUrlState";
import { useRuns } from "./RunsData";

/**
 * "What changes if …?": variant cards on the left (each locked until the student has predicted the outcome), the
 * runs on the right: validation bits per byte, training loss, learning rate and gradient norm on a shared x-axis
 * (tokens or wall-clock time), the numbers, and the stories each model writes.
 */

type Kind = "noise" | "quality" | "systems";
type Question = { key: string; label?: string; options: readonly string[]; answer: (v: RunData, b: RunData, thr: number) => number };

const QUESTIONS: Record<Kind, Question[]> = {
  noise: [{ key: "q", options: NOISE_OPTIONS, answer: (v, b) => noiseOutcome(v, b) }],
  quality: [{ key: "q", options: QUALITY_OPTIONS, answer: (v, b, t) => qualityOutcome(v, b, t) }],
  systems: [
    { key: "q", label: "Final quality", options: QUALITY_OPTIONS.slice(0, 3), answer: (v, b, t) => Math.min(2, qualityOutcome(v, b, t)) },
    { key: "speed", label: "Training speed", options: SPEED_OPTIONS, answer: (v, b) => ratioOutcome(v.median_tokens_per_s, b.median_tokens_per_s, "first") },
    { key: "mem", label: "GPU memory", options: MEMORY_OPTIONS, answer: (v, b) => ratioOutcome(v.peak_mem_gb, b.peak_mem_gb, "last") },
  ],
};

const Y_RANGES = ["end", "full"] as const;

type ChartName = "train" | "lr" | "grad";

export function RunExplorer({
  variants,
  kind,
  id,
  guided,
  charts = [],
  defaultX = "tokens",
}: {
  variants: string[];
  kind: Kind;
  id: string;
  /** the variants the guided steps walk through (default: all) */
  guided?: string[];
  /** the extra charts shown from the start (the others are behind "more charts") */
  charts?: ChartName[];
  defaultX?: "tokens" | "time";
}) {
  const { status, runs } = useRuns();
  const metas = variants.map((n) => VARIANTS.find((v) => v.name === n)!).filter(Boolean);
  const guidedNames = (guided ?? variants).join(",");
  const steps: Step[] = useMemo(
    () =>
      guidedNames.split(",").map((name) => {
        const m = VARIANTS.find((v) => v.name === name)!;
        return {
          id: name,
          do: (
            <>
              On the card <b>{m.short}</b>: make your guess, then click <b>Show the run</b>.
            </>
          ),
          target: `card-${name}`,
          check: (e) => e.type === "open" && e.name === name,
          observe: (e) => <>{String(e.verdict)}</>,
        };
      }),
    [guidedNames],
  );
  const guide = useGuide(`runs-${id}`, steps);
  const [active, setActive] = useUrlState<string>(`${id}`, "", (s) => (variants.includes(s) ? s : undefined));
  const [xAxis, setXAxis] = useState<"tokens" | "time">(defaultX);
  const [yRange, setYRange] = useUrlState(`${id}-y`, "end" as (typeof Y_RANGES)[number], parseChoice(Y_RANGES));
  const [hoverX, setHoverX] = useState<number | null>(null);

  if (status !== "ready") return <div className="not-prose rounded-2xl border border-dashed border-line px-5 py-10 text-center text-ink-3">The runs are not loaded (see the note at the top of the page).</div>;

  const meta = metas.find((m) => m.name === active);
  const v = meta ? runs[meta.name] : undefined;
  const b = runs[meta?.baseline ?? metas[0]?.baseline ?? "baseline"];
  const thr = sameThreshold(runs);

  return (
    <div className="not-prose grid gap-5 lg:grid-cols-[300px_1fr]">
      <div className="flex flex-col gap-3">
        <TryThis guide={guide} />
        <p className="px-1 text-[13px] leading-snug text-ink-3">
          {kind === "systems"
            ? "Each card asks about quality, speed and memory compared with the systems baseline."
            : "“Better” means lower bits per byte at the end of training: the model predicts new stories better."}
        </p>
        {metas.map((m) => (
          <GuideTarget key={m.name} guide={guide} id={`card-${m.name}`} block>
            <VariantCard
              meta={m}
              kind={kind}
              run={runs[m.name]}
              base={runs[m.baseline]}
              thr={thr}
              active={active === m.name}
              onOpen={() => {
                setActive(m.name);
                guide.report({ type: "open", name: m.name, verdict: verdict(m, runs) });
              }}
            />
          </GuideTarget>
        ))}
      </div>
      <div className="min-w-0 rounded-2xl border border-line bg-surface p-5">
        {!b ? (
          <div className="py-10 text-center text-ink-3">The baseline run is missing.</div>
        ) : (
          <RunCharts
            base={b}
            variant={v}
            meta={meta}
            xAxis={xAxis}
            setXAxis={setXAxis}
            yRange={yRange}
            setYRange={setYRange}
            hoverX={hoverX}
            setHoverX={setHoverX}
            thr={thr}
            charts={charts}
            systems={kind === "systems"}
            verdictText={meta ? verdict(meta, runs) : null}
          />
        )}
      </div>
    </div>
  );
}

function VariantCard({
  meta,
  kind,
  run,
  base,
  thr,
  active,
  onOpen,
}: {
  meta: Variant;
  kind: Kind;
  run?: RunData;
  base?: RunData;
  thr: number;
  active: boolean;
  onOpen: () => void;
}) {
  const qs = QUESTIONS[kind];
  const preds = qs.map((q) => usePrediction(`runs-${meta.name}-${q.key}`)); // eslint-disable-line react-hooks/rules-of-hooks
  const answered = preds.every(([p]) => p !== null);
  const available = !!run && !!base;

  return (
    <div
      className="rounded-xl border bg-surface px-4 py-3 transition-colors"
      style={{ borderColor: active ? "var(--q)" : "var(--border)", boxShadow: active ? "0 0 0 1px var(--q)" : undefined }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[15.5px] font-semibold text-ink">{meta.short}</div>
        {!available && <span className="text-[12px] text-ink-3">not trained yet</span>}
      </div>
      <div className="mt-0.5 text-[13.5px] leading-snug text-ink-2">{meta.question}</div>
      {available &&
        qs.map((q, i) => {
          const [p, setP] = preds[i];
          const truth = q.answer(run!, base!, thr);
          return (
            <div key={q.key} className="mt-2.5">
              <div className="mb-1 text-[12px] font-medium uppercase tracking-wide" style={{ color: "var(--predict)" }}>
                {q.label ? `${q.label}: your prediction` : "Your prediction"}
              </div>
              {p === null ? (
                <div className="flex flex-wrap gap-1.5">
                  {q.options.map((o, j) => (
                    <button
                      key={o}
                      data-predict-option={j}
                      onClick={() => setP({ choice: j, skipped: false })}
                      className="sb-focus rounded-md border border-line bg-surface-2 px-2 py-1 text-[13px] text-ink hover:border-[var(--predict)]"
                    >
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-start gap-2 text-[13.5px]">
                  <span
                    className="mt-[2px] inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ background: p.choice === truth ? "var(--good-mark)" : "var(--ink-3)" }}
                    aria-label={p.choice === truth ? "correct" : "not correct"}
                  >
                    {p.choice === truth ? "✓" : "–"}
                  </span>
                  <span className="text-ink-2">
                    You: <span className="text-ink">{q.options[p.choice ?? 0]}</span>
                    {p.choice !== truth && (
                      <>
                        {" "}
                        · actual: <span className="font-medium text-ink">{q.options[truth]}</span>
                      </>
                    )}
                  </span>
                  <button onClick={() => setP(null)} className="sb-focus ml-auto text-[12px] text-ink-3 underline underline-offset-2">
                    redo
                  </button>
                </div>
              )}
            </div>
          );
        })}
      {available && (
        <button
          onClick={onOpen}
          disabled={!answered}
          className={`sb-focus mt-3 w-full rounded-md px-3 py-1.5 text-[13.5px] font-medium transition-colors disabled:cursor-not-allowed ${
            active ? "bg-q text-white" : "border border-line text-ink hover:bg-surface-2 disabled:opacity-50"
          }`}
        >
          {answered ? (active ? "Showing this run" : "Show the run →") : "Predict first to see the run"}
        </button>
      )}
    </div>
  );
}

function smooth(ys: number[], w = 5): number[] {
  return ys.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - w + 1); j <= i; j++) {
      if (Number.isFinite(ys[j])) {
        s += ys[j];
        n++;
      }
    }
    return n ? s / n : NaN;
  });
}

function RunCharts({
  base,
  variant,
  meta,
  xAxis,
  setXAxis,
  yRange,
  setYRange,
  hoverX,
  setHoverX,
  thr,
  charts,
  systems,
  verdictText,
}: {
  charts: ChartName[];
  /** speed, memory and wall-clock only where all runs come from the same script on the same GPU (the systems runs) */
  systems: boolean;
  verdictText: string | null;
  base: RunData;
  variant?: RunData;
  meta?: Variant;
  xAxis: "tokens" | "time";
  setXAxis: (v: "tokens" | "time") => void;
  yRange: "end" | "full";
  setYRange: (v: "end" | "full") => void;
  hoverX: number | null;
  setHoverX: (v: number | null) => void;
  thr: number;
}) {
  const [more, setMore] = useState(false);
  const xKind = systems ? xAxis : "tokens";
  const show = (c: ChartName) => more || charts.includes(c);
  const xs = (r: RunData, which: "train" | "val") => (xKind === "tokens" ? r[which].tokens : r[which].wall_s);
  const BASE_COLOR = "var(--ink-3)";
  const VAR_COLOR = "var(--q)";
  const baseLabel = meta?.baseline === "sys_base" ? "systems baseline" : "baseline";
  const varLabel = meta?.short ?? "";

  const mk = (r: RunData, which: "train" | "val", ys: number[], color: string, label: string, idv: string, width = 2.2): Series => ({
    id: idv,
    label,
    color,
    width,
    points: xs(r, which).map((x, i) => ({ x, y: Number.isFinite(ys[i]) ? ys[i] : null })),
  });

  const runsShown = [base, ...(variant ? [variant] : [])];
  const valSeries = [mk(base, "val", base.val.bpb, BASE_COLOR, baseLabel, "b"), ...(variant ? [mk(variant, "val", variant.val.bpb, VAR_COLOR, varLabel, "v", 2.6)] : [])];
  const trainSeries = [
    mk(base, "train", smooth(base.train.loss), BASE_COLOR, baseLabel, "b"),
    ...(variant ? [mk(variant, "train", smooth(variant.train.loss), VAR_COLOR, varLabel, "v", 2.4)] : []),
  ];
  const lrSeries = [mk(base, "train", base.train.lr, BASE_COLOR, baseLabel, "b", 2), ...(variant ? [mk(variant, "train", variant.train.lr, VAR_COLOR, varLabel, "v", 2)] : [])];
  const gnSeries = [
    mk(base, "train", base.train.grad_norm, BASE_COLOR, baseLabel, "b", 1.4),
    ...(variant ? [mk(variant, "train", variant.train.grad_norm, VAR_COLOR, varLabel, "v", 1.6)] : []),
  ];

  const allVal = runsShown.flatMap((r) => r.val.bpb.filter(Number.isFinite));
  const minVal = Math.min(...allVal);
  const endMax = Math.max(...runsShown.map((r) => r.val.bpb[Math.floor(r.val.bpb.length / 3)] ?? r.val.bpb[0]).filter(Number.isFinite));
  const yDomain: [number, number] | undefined = yRange === "end" && allVal.length > 3 ? [minVal - (endMax - minVal) * 0.08, endMax] : undefined;
  const xMax = Math.max(...runsShown.map((r) => Math.max(...xs(r, "train"), ...xs(r, "val"))));
  const xFormat = xKind === "tokens" ? fmtTokens : fmtDuration;
  const xLabel = xKind === "tokens" ? "training tokens" : "wall-clock time";
  const clip = Number(base.config.grad_clip ?? 1);

  const allTrain = runsShown.flatMap((r) => smooth(r.train.loss).filter(Number.isFinite));
  const trainDomain: [number, number] | undefined = allTrain.length
    ? [Math.min(...allTrain) * 0.97, Math.min(Math.max(...allTrain), Math.min(...allTrain) * 2.2)]
    : undefined;
  const gnAll = runsShown.flatMap((r) => r.train.grad_norm.filter(Number.isFinite)).sort((a, c) => a - c);
  const gnTop = gnAll.length ? Math.max(clip * 1.5, gnAll[Math.floor(gnAll.length * 0.995)] * 1.1) : undefined;

  const dBpb = variant?.final_bpb != null && base.final_bpb != null ? variant.final_bpb - base.final_bpb : null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {systems && <Segmented size="sm" label={undefined} value={xAxis} onChange={setXAxis} options={[{ value: "tokens", label: "x: tokens" }, { value: "time", label: "x: wall-clock time" }]} />}
        <Segmented size="sm" value={yRange} onChange={setYRange} options={[{ value: "end", label: "zoom on the end" }, { value: "full", label: "full range" }]} />
      </div>
      {variant && verdictText ? (
        <div className="mb-4 rounded-xl border px-4 py-3 text-[15.5px] leading-snug text-ink" style={{ borderColor: "color-mix(in srgb, var(--q) 35%, transparent)", background: "var(--q-soft)" }}>
          <div className="mb-0.5 text-[12px] font-semibold uppercase tracking-wider text-q">In one sentence</div>
          {verdictText}
        </div>
      ) : (
        <div className="mb-4 rounded-xl border border-dashed border-line px-4 py-3 text-[14.5px] text-ink-3">
          This shows the baseline run alone. Make a guess on a card on the left and click “Show the run” to compare.
        </div>
      )}

      <div className={`grid grid-cols-2 gap-2 ${systems ? "md:grid-cols-4" : ""}`}>
        <StatTile
          label="final val bpb"
          value={variant ? (variant.diverged ? "diverged" : variant.final_bpb?.toFixed(4) ?? "–") : base.final_bpb?.toFixed(4) ?? "–"}
          sub={
            variant
              ? variant.diverged
                ? `loss became NaN after step ${variant.diverged.last_logged_step}`
                : dBpb != null
                  ? `${dBpb >= 0 ? "+" : "−"}${Math.abs(dBpb).toFixed(4)} vs ${baseLabel}${Math.abs(dBpb) <= thr && meta?.group !== "noise" ? " (within noise)" : ""}`
                  : ""
              : baseLabel
          }
        />
        {systems ? (
        <>
        <StatTile
          label="throughput"
          value={fmtK((variant ?? base).median_tokens_per_s)}
          sub={variant && base.median_tokens_per_s && variant.median_tokens_per_s ? `${ratio(variant.median_tokens_per_s, base.median_tokens_per_s)} × ${baseLabel}` : "tokens per second"}
        />
        <StatTile
          label="peak GPU memory"
          value={(variant ?? base).peak_mem_gb ? `${(variant ?? base).peak_mem_gb.toFixed(2)} GB` : "n/a"}
          sub={variant && base.peak_mem_gb ? `${ratio(variant.peak_mem_gb, base.peak_mem_gb)} × ${baseLabel}` : "max. allocated"}
        />
        <StatTile label="wall-clock time" value={fmtDuration((variant ?? base).wall_s)} sub={variant ? `${baseLabel}: ${fmtDuration(base.wall_s)}` : "training only, incl. evaluations"} />
        </>
        ) : (
          <StatTile
            label="tokens trained"
            value={fmtTokens(tokensTrained(variant ?? base))}
            sub={
              variant
                ? `${variant.diverged ? "stopped early · " : ""}${baseLabel}: ${fmtTokens(tokensTrained(base))}`
                : "how much text the model read"
            }
          />
        )}
      </div>

      <div className="mt-5">
        <LineChart
          title="Validation bits per byte (lower is better)"
          series={valSeries}
          height={300}
          xLabel={xLabel}
          yLabel="bits per byte"
          xDomain={[0, xMax]}
          yDomain={yDomain}
          xFormat={xFormat}
          yFormat={(y) => y.toFixed(yDomain && yDomain[1] - yDomain[0] < 0.3 ? 3 : 2)}
          hoverX={hoverX}
          onHoverX={setHoverX}
          caption="Evaluated again and again during training on the clean validation stories, which no run trains on."
        />
      </div>
      {show("train") && (
      <div className="mt-5">
        <LineChart
          title="Training loss (nats per token, on each run's own training data)"
          series={trainSeries}
          height={200}
          xLabel={xLabel}
          xDomain={[0, xMax]}
          yDomain={trainDomain}
          xFormat={xFormat}
          yFormat={(y) => y.toFixed(2)}
          hoverX={hoverX}
          onHoverX={setHoverX}
          caption="Moving average over 5 logged steps. A raw-data run measures this loss on raw text, so compare its shape, not its level."
        />
      </div>
      )}
      {(show("lr") || show("grad")) && (
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <LineChart
          title="Learning rate"
          series={lrSeries}
          height={150}
          xDomain={[0, xMax]}
          xFormat={xFormat}
          yDomain={[0, Math.max(...runsShown.flatMap((r) => r.train.lr.filter(Number.isFinite))) * 1.1]}
          yFormat={(y) => (y === 0 ? "0" : y.toExponential(1))}
          yTicks={3}
          hoverX={hoverX}
          onHoverX={setHoverX}
          showTableToggle={false}
        />
        <LineChart
          title="Gradient norm before clipping"
          series={gnSeries}
          height={150}
          xDomain={[0, xMax]}
          yDomain={gnTop ? [0, gnTop] : undefined}
          xFormat={xFormat}
          yFormat={(y) => y.toFixed(1)}
          yTicks={3}
          hline={clip < 100 ? { y: clip, label: `clip at ${clip}` } : undefined}
          hoverX={hoverX}
          onHoverX={setHoverX}
          showTableToggle={false}
        />
      </div>
      )}
      {!more && (["train", "lr", "grad"] as ChartName[]).some((c) => !charts.includes(c)) && (
        <button onClick={() => setMore(true)} className="sb-focus mt-4 text-[13.5px] text-ink-2 underline underline-offset-2 hover:text-ink">
          Show more charts (training loss, learning rate, gradient norm)
        </button>
      )}

      <details className="mt-5 rounded-xl border border-line">
        <summary className="sb-focus cursor-pointer rounded-xl px-4 py-2.5 text-[14.5px] font-medium text-ink">Stories written at the end of training</summary>
        <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
          {[base, ...(variant ? [variant] : [])].map((r, i) => (
            <div key={r.name} className="min-w-0">
              <div className="mb-1 text-[12.5px] font-semibold uppercase tracking-wide" style={{ color: i === 0 ? "var(--ink-2)" : "var(--q)" }}>
                {i === 0 ? baseLabel : varLabel}
              </div>
              {r.samples.length ? (
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{r.samples[0].slice(0, 700)}</p>
              ) : (
                <p className="text-[14px] text-ink-3">No samples.</p>
              )}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

/** the planned token budget, or where a diverged run stopped */
function tokensTrained(r: RunData): number {
  return r.diverged ? (r.train.tokens[r.train.tokens.length - 1] ?? 0) : Number(r.config.total_tokens);
}

function fmtK(v: number | null): string {
  if (!v) return "–";
  return v >= 1e6 ? `${(v / 1e6).toFixed(2)}M tok/s` : `${Math.round(v / 1e3)}k tok/s`;
}

function ratio(a: number, b: number): string {
  return (a / b).toFixed(2);
}

/** "Your predictions: 7 of 10" over all cards of the page. */
export function PredictionScore() {
  const { status, runs } = useRuns();
  const [tick, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    window.addEventListener("sbl:predictions", f);
    return () => window.removeEventListener("sbl:predictions", f);
  }, []);
  const thr = status === "ready" ? sameThreshold(runs) : 0;
  const result = useMemo(() => {
    if (status !== "ready" || typeof window === "undefined") return null;
    let right = 0;
    let total = 0;
    for (const m of VARIANTS) {
      const kind: Kind = m.group === "noise" ? "noise" : m.group === "systems" ? "systems" : "quality";
      const run = runs[m.name];
      const base = runs[m.baseline];
      if (!run || !base) continue;
      for (const q of QUESTIONS[kind]) {
        try {
          const raw = localStorage.getItem(`sbl:pred:runs-${m.name}-${q.key}`);
          if (!raw) continue;
          const p = JSON.parse(raw);
          if (p.skipped) continue;
          total++;
          if (p.choice === q.answer(run, base, thr)) right++;
        } catch {
          /* ignore */
        }
      }
    }
    return { right, total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, runs, thr, tick]);

  if (!result) return null;
  return (
    <div className="not-prose my-6 flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface px-5 py-4">
      <div className="text-[15px] text-ink-2">Your predictions on this page</div>
      <div className="text-[26px] font-semibold text-ink">
        {result.right} <span className="text-[16px] font-normal text-ink-3">of {result.total} right</span>
      </div>
    </div>
  );
}

/** The plain-language results of some variants, for a scene's takeaway. */
export function Verdicts({ names }: { names: string[] }) {
  const { status, runs } = useRuns();
  if (status !== "ready") return null;
  return (
    <ul className="mt-2 space-y-1.5 text-[15px] font-normal text-ink" style={{ listStyle: "none", padding: 0 }}>
      {names.map((n) => {
        const m = VARIANTS.find((v) => v.name === n);
        return m ? (
          <li key={n} className="flex gap-2">
            <span className="text-ink-3" aria-hidden>
              ›
            </span>
            <span>{verdict(m, runs)}</span>
          </li>
        ) : null;
      })}
    </ul>
  );
}
