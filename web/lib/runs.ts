/**
 * The runs of the "What changes if …?" page: the JSON files written by tools/collect_runs.py.
 *
 * The answers to the predictions are not hard-coded: they are computed from the runs, with the run-to-run noise
 * (the baseline trained with another seed) as the yardstick for "about the same".
 */

export type RunData = {
  name: string;
  group: "baseline" | "noise" | "data" | "optim" | "systems";
  label: string;
  data: "clean" | "raw";
  hardware: string;
  config: Record<string, number | string | boolean | null>;
  params: number | null;
  final_bpb: number | null;
  diverged: { diverged: true; last_logged_step: number; message: string } | null;
  median_tokens_per_s: number | null;
  peak_mem_gb: number;
  wall_s: number;
  train: { step: number[]; tokens: number[]; loss: number[]; lr: number[]; grad_norm: number[]; wall_s: number[] };
  val: { step: number[]; tokens: number[]; bpb: number[]; wall_s: number[] };
  samples: string[];
};

export type IndexEntry = { name: string; group: string; label: string; final_bpb: number | null; diverged: unknown };

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function loadRuns(folder: "runs" | "runs-demo"): Promise<Record<string, RunData> | null> {
  const idx = await fetch(`${BASE}/data/${folder}/index.json`).catch(() => null);
  if (!idx || !idx.ok) return null;
  const entries = (await idx.json()) as IndexEntry[];
  const runs = await Promise.all(
    entries.map((e) =>
      fetch(`${BASE}/data/${folder}/${e.name}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<RunData>) : null))
        .catch(() => null),
    ),
  );
  const out: Record<string, RunData> = {};
  for (const r of runs) if (r) out[r.name] = r;
  return Object.keys(out).length ? out : null;
}

/** The variants of the page, with the baseline each is compared with. */
export type Variant = {
  name: string;
  short: string;
  group: "noise" | "data" | "optim" | "systems";
  baseline: string;
  /** the question, in the words of the card */
  question: string;
};

export const VARIANTS: Variant[] = [
  { name: "seed1", short: "Other random seed", group: "noise", baseline: "baseline", question: "Same settings, another random seed (initial weights and data order)." },
  { name: "raw", short: "Raw crawl", group: "data", baseline: "baseline", question: "Train on the raw crawl instead of the cleaned corpus." },
  { name: "half_tokens", short: "Clean, half the tokens", group: "data", baseline: "baseline", question: "Clean data, but only 75M tokens instead of 150M." },
  { name: "lr_low", short: "Learning rate ×⅓", group: "optim", baseline: "baseline", question: "Peak learning rate 1e-3 instead of 3e-3." },
  { name: "lr_high", short: "Learning rate ×3.3", group: "optim", baseline: "baseline", question: "Peak learning rate 1e-2 instead of 3e-3." },
  { name: "lr_xhigh", short: "Learning rate ×10", group: "optim", baseline: "baseline", question: "Peak learning rate 3e-2 instead of 3e-3." },
  { name: "no_warmup", short: "No warmup", group: "optim", baseline: "baseline", question: "Start at the full learning rate, without the linear warmup." },
  { name: "no_clip", short: "No gradient clipping", group: "optim", baseline: "baseline", question: "No clipping of the gradient norm (grad_clip = 1.0 in the baseline)." },
  { name: "const_lr", short: "Constant learning rate", group: "optim", baseline: "baseline", question: "Keep the peak learning rate to the end instead of the cosine decay." },
  { name: "sys_fp32", short: "fp32 instead of fp16", group: "systems", baseline: "sys_base", question: "Train in float32 instead of fp16 autocast (amp=false)." },
  { name: "sys_mb4", short: "Micro-batch 4", group: "systems", baseline: "sys_base", question: "Micro-batches of 4 sequences (16 accumulation steps) instead of 16 (4 steps). Same 32,768 tokens per optimiser step." },
  { name: "sys_mb64", short: "Micro-batch 64", group: "systems", baseline: "sys_base", question: "One micro-batch of 64 sequences (no accumulation) instead of 4 × 16. Same tokens per step." },
];

export const QUALITY_OPTIONS = ["Better", "About the same", "Worse", "Training breaks down"] as const;
export const SPEED_OPTIONS = ["Faster", "About the same", "Slower"] as const;
export const MEMORY_OPTIONS = ["Less memory", "About the same", "More memory"] as const;
export const NOISE_OPTIONS = ["Identical", "Less than 0.01 bpb", "0.01 to 0.05 bpb", "More than 0.05 bpb"] as const;

/** "About the same" = within twice the seed-to-seed difference (at least 0.005 bits per byte). */
export function sameThreshold(runs: Record<string, RunData>): number {
  const a = runs.baseline?.final_bpb;
  const b = runs.seed1?.final_bpb;
  const noise = a != null && b != null ? Math.abs(a - b) : 0;
  return Math.max(0.005, 2 * noise);
}

export function qualityOutcome(v: RunData, base: RunData, thr: number): number {
  if (v.diverged || v.final_bpb == null) return 3;
  const d = v.final_bpb - (base.final_bpb ?? v.final_bpb);
  if (d < -thr) return 0;
  if (d > thr) return 2;
  return 1;
}

export function noiseOutcome(v: RunData, base: RunData): number {
  const d = Math.abs((v.final_bpb ?? 0) - (base.final_bpb ?? 0));
  if (d < 1e-6) return 0;
  if (d < 0.01) return 1;
  if (d < 0.05) return 2;
  return 3;
}

/** Ratios within ±10% count as "about the same". */
export function ratioOutcome(v: number | null, base: number | null, higherIs: "first" | "last"): number {
  if (!v || !base) return 1;
  const r = v / base;
  if (r > 1.1) return higherIs === "first" ? 0 : 2;
  if (r < 1 / 1.1) return higherIs === "first" ? 2 : 0;
  return 1;
}

/** The run-to-run noise: |baseline − baseline with another seed| (0 if the seed run is missing). */
export function noiseLevel(runs: Record<string, RunData>): number {
  const a = runs.baseline?.final_bpb;
  const b = runs.seed1?.final_bpb;
  return a != null && b != null ? Math.abs(a - b) : 0;
}

/** One plain-language sentence about what a variant did, computed from the data. */
export function verdict(meta: Variant, runs: Record<string, RunData>): string {
  const v = runs[meta.name];
  const b = runs[meta.baseline];
  if (!v || !b) return `${meta.short}: this run has not been trained yet.`;
  const noise = noiseLevel(runs);
  const thr = sameThreshold(runs);
  const f = (x: number) => x.toFixed(3);
  if (meta.group === "noise") {
    const d = Math.abs((v.final_bpb ?? 0) - (b.final_bpb ?? 0));
    return `Two runs with identical settings ended ${f(d)} bits per byte apart. Use that as your yardstick: smaller differences between other runs could be luck.`;
  }
  if (v.diverged || v.final_bpb == null) {
    return `${meta.short}: training broke down after step ${v.diverged?.last_logged_step ?? "?"}. The loss became NaN and the run stopped.`;
  }
  const d = v.final_bpb - (b.final_bpb ?? v.final_bpb);
  const within = Math.abs(d) <= thr;
  const quality = within
    ? `ended within the seed-to-seed noise of the ${meta.baseline === "sys_base" ? "systems baseline" : "baseline"} (${f(v.final_bpb)} vs ${f(b.final_bpb!)}): no clear effect on quality`
    : `ended at ${f(v.final_bpb)} bits per byte, ${f(Math.abs(d))} ${d < 0 ? "lower (better)" : "higher (worse)"} than the baseline's ${f(b.final_bpb!)}${
        noise > 0 ? `. That is ${(Math.abs(d) / noise).toFixed(1)}× the difference between two seeds, so it is a real effect` : ""
      }`;
  if (meta.group !== "systems") return `${meta.short} ${quality}.`;
  const speed = v.median_tokens_per_s && b.median_tokens_per_s ? `${(v.median_tokens_per_s / b.median_tokens_per_s).toFixed(2)}× the speed` : "speed not measured";
  const mem = v.peak_mem_gb && b.peak_mem_gb ? `${(v.peak_mem_gb / b.peak_mem_gb).toFixed(2)}× the GPU memory` : "GPU memory not measured on this hardware";
  return `${meta.short} ${quality}, at ${speed} and ${mem}.`;
}

export function fmtTokens(v: number): string {
  if (v >= 1e9) return `${+(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${+(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`;
  if (v >= 1e3) return `${+(v / 1e3).toFixed(0)}k`;
  return String(Math.round(v));
}

export function fmtDuration(s: number): string {
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}
