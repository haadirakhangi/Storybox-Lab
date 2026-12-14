/**
 * The sampling distribution of storybox/generate.py (NB4 sample_next), as probabilities instead of one draw:
 *
 *   logits = logits / temperature
 *   top_k:  keep the logits >= the k-th largest (ties at the boundary stay, as with masked_fill(logits < kth))
 *   top_p:  top_p_filter: keep the smallest set of most likely tokens whose probabilities sum to >= top_p
 *   probs  = softmax(logits)
 *
 * Golden tests (sampling.test.ts) compare this with the Python originals.
 */

export function softmax(logits: ArrayLike<number>): number[] {
  let max = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > max) max = logits[i];
  const out = new Array<number>(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    const e = logits[i] === -Infinity ? 0 : Math.exp(logits[i] - max);
    out[i] = e;
    sum += e;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

/** Indices sorted by value, largest first (stable). */
export function argsortDesc(values: ArrayLike<number>): number[] {
  const idx = Array.from({ length: values.length }, (_, i) => i);
  idx.sort((a, b) => values[b] - values[a] || a - b);
  return idx;
}

export type SamplingSettings = { temperature: number; topK?: number | null; topP?: number | null };

/** The distribution that sample_next draws from. temperature 0 = greedy (all mass on the argmax). */
export function samplingProbs(logits: ArrayLike<number>, s: SamplingSettings): number[] {
  const V = logits.length;
  if (s.temperature === 0) {
    const order = argsortDesc(logits);
    const out = new Array<number>(V).fill(0);
    out[order[0]] = 1;
    return out;
  }
  let lg = Array.from(logits, (v) => v / s.temperature);
  if (s.topK != null) {
    const sorted = [...lg].sort((a, b) => b - a);
    const kth = sorted[Math.min(s.topK, V) - 1];
    lg = lg.map((v) => (v < kth ? -Infinity : v));
  }
  if (s.topP != null) {
    // top_p_filter: sort, probs, remove where cumsum - p > top_p
    const order = argsortDesc(lg);
    const sortedLg = order.map((i) => lg[i]);
    const p = softmax(sortedLg);
    let cum = 0;
    const keep = new Array<boolean>(V);
    for (let r = 0; r < V; r++) {
      cum += p[r];
      keep[r] = !(cum - p[r] > s.topP);
    }
    const out = new Array<number>(V).fill(-Infinity);
    order.forEach((i, r) => {
      if (keep[r]) out[i] = sortedLg[r];
    });
    lg = out;
  }
  return softmax(lg);
}

/** Entropy in bits. */
export function entropyBits(p: ArrayLike<number>): number {
  let h = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) h -= p[i] * Math.log2(p[i]);
  return h;
}

/** Probability mass outside the k most likely tokens. */
export function tailMass(p: ArrayLike<number>, k: number): number {
  const sorted = Array.from(p).sort((a, b) => b - a);
  let top = 0;
  for (let i = 0; i < Math.min(k, sorted.length); i++) top += sorted[i];
  return Math.max(0, 1 - top);
}

/** Smallest number of tokens whose mass reaches p (the size of the top-p nucleus). */
export function nucleusSize(p: ArrayLike<number>, topP: number): number {
  const sorted = Array.from(p).sort((a, b) => b - a);
  let cum = 0;
  for (let i = 0; i < sorted.length; i++) {
    cum += sorted[i];
    if (cum >= topP) return i + 1;
  }
  return sorted.length;
}

/** P(at least one event in N independent steps) for per-step probabilities t_1..t_N. */
export function atLeastOnce(perStep: number[]): number {
  let none = 1;
  for (const t of perStep) none *= 1 - t;
  return 1 - none;
}
