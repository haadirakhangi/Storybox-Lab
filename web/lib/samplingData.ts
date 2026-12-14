/** The file written by tools/export_logits.py: next-token distributions of a trained StoryBox model. */

export type SamplingPrompt = { text: string; note: string; tokens: string[]; logits: number[]; entropy_bits: number };
export type PathStep = {
  id: number;
  p: number;
  rank: number;
  entropy_bits: number;
  top: [number, number][];
  /** tail[t][j]: probability mass outside the top-KS[j] tokens at temperature TEMPERATURES[t] */
  tail: number[][];
};
export type SamplingData = {
  model: { name: string; params: number; d_model: number; n_layers: number; vocab_size: number; tokens: number | null };
  temperatures: number[];
  ks: number[];
  vocab: string[];
  prompts: SamplingPrompt[];
  paths: { prompt: string; steps: PathStep[] }[];
};

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export async function loadSampling(folder: "sampling" | "sampling-demo"): Promise<SamplingData | null> {
  const r = await fetch(`${BASE}/data/${folder}/sampling.json`).catch(() => null);
  if (!r || !r.ok) return null;
  return (await r.json()) as SamplingData;
}

/** A token as displayed: a leading space as "␣", a newline as "↵". */
export function showToken(s: string): string {
  return s.replace(/\n/g, "↵").replace(/^ /, "␣");
}
