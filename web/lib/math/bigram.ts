/**
 * The bigram model of Notebook 1 (Sections 3, 4 and 6) and the small optimisation examples of Section 5.
 * Golden-tested against PyTorch in bigram.test.ts (fixtures from tools/export_bigram.py).
 *
 * Matrices are flat, row-major V x V arrays: entry a*V + b belongs to the pair "a followed by b".
 */

export type BigramData = {
  chars: string;
  V: number;
  /** pair counts of the training text (stories_small.jsonl) */
  N: number[];
  /** pair counts of the validation text */
  M: number[];
  unigram: number[];
  train_chars: number;
  val_chars: number;
  n_stories: number;
  /** pair counts of the first n characters of the training text: [index, count, index, count, ...] */
  prefixes: Record<string, { stories: number; pairs: number[] }>;
  words: { total: number; distinct: number; once: number; rle: [number, number][]; top: [string, number][]; vocab: string[] };
  ref: { bpc_bigram: number; bpc_unigram: number; bpc_train: number; unseen_pairs: number; unseen_occurrences: number };
};

export function denseFromPairs(pairs: number[], V: number): Float64Array {
  const N = new Float64Array(V * V);
  for (let i = 0; i < pairs.length; i += 2) N[pairs[i]] = pairs[i + 1];
  return N;
}

export function rowSums(N: ArrayLike<number>, V: number): Float64Array {
  const s = new Float64Array(V);
  for (let a = 0; a < V; a++) {
    let t = 0;
    for (let b = 0; b < V; b++) t += N[a * V + b];
    s[a] = t;
  }
  return s;
}

/** p(b | a) = (count(a→b) + α) / (count(a) + αV) for one row. */
export function probRow(N: ArrayLike<number>, V: number, a: number, alpha: number): Float64Array {
  const p = new Float64Array(V);
  let t = 0;
  for (let b = 0; b < V; b++) t += N[a * V + b];
  const den = t + alpha * V;
  for (let b = 0; b < V; b++) p[b] = den > 0 ? (N[a * V + b] + alpha) / den : 1 / V;
  return p;
}

export function probMatrix(N: ArrayLike<number>, V: number, alpha: number): Float64Array {
  const P = new Float64Array(V * V);
  for (let a = 0; a < V; a++) P.set(probRow(N, V, a, alpha), a * V);
  return P;
}

/**
 * Bits per character of the smoothed bigram model estimated from the counts N, on a text whose pair counts are T:
 * the average of −log2 p(b | a) over all pairs of that text. Infinity if the text has a pair with probability 0.
 */
export function bitsPerChar(N: ArrayLike<number>, T: ArrayLike<number>, V: number, alpha: number): number {
  const sums = rowSums(N, V);
  let bits = 0;
  let n = 0;
  for (let a = 0; a < V; a++) {
    const den = sums[a] + alpha * V;
    for (let b = 0; b < V; b++) {
      const c = T[a * V + b];
      if (c === 0) continue;
      const p = den > 0 ? (N[a * V + b] + alpha) / den : 1 / V;
      if (p === 0) return Infinity;
      bits -= c * Math.log2(p);
      n += c;
    }
  }
  return bits / n;
}

/** How many pair kinds, and how many pair occurrences, of the text T never occur in N. */
export function unseen(N: ArrayLike<number>, T: ArrayLike<number>): { kinds: number; occurrences: number } {
  let kinds = 0;
  let occurrences = 0;
  for (let i = 0; i < T.length; i++)
    if (T[i] > 0 && N[i] === 0) {
      kinds++;
      occurrences += T[i];
    }
  return { kinds, occurrences };
}

/** The share of all word occurrences that belong to the k most frequent words. rle: [frequency, how many words]. */
export function coverage(rle: [number, number][], k: number, total: number): number {
  let left = k;
  let s = 0;
  for (const [f, n] of rle) {
    const take = Math.min(left, n);
    s += take * f;
    left -= take;
    if (left <= 0) break;
  }
  return s / total;
}

/** The rank–frequency curve, thinned to about `per` points per factor of 10 in the rank. */
export function rankFrequency(rle: [number, number][], per = 24): { r: number; f: number }[] {
  const pts: { r: number; f: number }[] = [];
  let rank = 1;
  let next = 1;
  for (const [f, n] of rle) {
    const last = rank + n - 1;
    while (next <= last) {
      pts.push({ r: next, f });
      next = Math.max(next + 1, Math.ceil(next * Math.pow(10, 1 / per)));
    }
    rank = last + 1;
  }
  const lastF = rle[rle.length - 1][0];
  if (pts[pts.length - 1].r !== rank - 1) pts.push({ r: rank - 1, f: lastF });
  return pts;
}

/** Draws an index from a probability vector with one uniform number u in [0, 1). */
export function draw(p: ArrayLike<number>, u: number): number {
  let c = 0;
  for (let i = 0; i < p.length; i++) {
    c += p[i];
    if (u < c) return i;
  }
  return p.length - 1;
}

// ---------------------------------------------------------------- Section 5: gradient descent

/** Gradient descent on f(w) = (w − 3)² + 1: w ← w − η · 2(w − 3). */
export function gdTrajectory(lr: number, steps = 30, w0 = -2): number[] {
  const out = [w0];
  let w = w0;
  for (let i = 0; i < steps; i++) {
    w = w - lr * 2 * (w - 3);
    out.push(w);
  }
  return out;
}

// ---------------------------------------------------------------- Section 6: softmax and cross-entropy

/** log softmax with the maximum subtracted first (no overflow). */
export function logSoftmax(z: ArrayLike<number>): number[] {
  let m = -Infinity;
  for (let i = 0; i < z.length; i++) m = Math.max(m, z[i]);
  let s = 0;
  for (let i = 0; i < z.length; i++) s += Math.exp(z[i] - m);
  const ls = Math.log(s);
  return Array.from(z, (v) => v - m - ls);
}

export function softmax(z: ArrayLike<number>): number[] {
  return logSoftmax(z).map(Math.exp);
}

/** Cross-entropy in nats of one row of logits against the target index. */
export function crossEntropy(z: ArrayLike<number>, target: number): number {
  return -logSoftmax(z)[target];
}

/** The softmax computed naively in float32, e^z / Σ e^z, which overflows for z above about 88. */
export function naiveSoftmax32(z: ArrayLike<number>): number[] {
  const e = Array.from(z, (v) => Math.fround(Math.exp(Math.fround(v))));
  const s = Math.fround(e.reduce((a, b) => Math.fround(a + b), 0));
  return e.map((v) => Math.fround(v / s));
}

// ---------------------------------------------------------------- Section 6.2: the neural bigram

/**
 * The neural bigram model: a V x V matrix of logits W, trained with Adam (PyTorch's update rule) on the
 * cross-entropy of the training pairs. `stepFull` uses the gradient over all pairs of the counts (the average of all
 * possible mini-batches); `stepBatch` draws a mini-batch of pairs, as the notebook does.
 */
export class NeuralBigram {
  V: number;
  W: Float64Array;
  private m: Float64Array;
  private v: Float64Array;
  private t = 0;
  lr: number;
  private b1 = 0.9;
  private b2 = 0.999;
  private eps = 1e-8;

  constructor(V: number, lr = 0.1) {
    this.V = V;
    this.lr = lr;
    this.W = new Float64Array(V * V);
    this.m = new Float64Array(V * V);
    this.v = new Float64Array(V * V);
  }

  get steps() {
    return this.t;
  }

  /** softmax of every row of W */
  probs(): Float64Array {
    const { V, W } = this;
    const P = new Float64Array(V * V);
    for (let a = 0; a < V; a++) {
      let m = -Infinity;
      for (let b = 0; b < V; b++) m = Math.max(m, W[a * V + b]);
      let s = 0;
      for (let b = 0; b < V; b++) s += Math.exp(W[a * V + b] - m);
      for (let b = 0; b < V; b++) P[a * V + b] = Math.exp(W[a * V + b] - m) / s;
    }
    return P;
  }

  /** Bits per character on a text with pair counts T. */
  bits(T: ArrayLike<number>): number {
    const { V, W } = this;
    let bits = 0;
    let n = 0;
    for (let a = 0; a < V; a++) {
      let m = -Infinity;
      for (let b = 0; b < V; b++) m = Math.max(m, W[a * V + b]);
      let s = 0;
      for (let b = 0; b < V; b++) s += Math.exp(W[a * V + b] - m);
      const lse = m + Math.log(s);
      for (let b = 0; b < V; b++) {
        const c = T[a * V + b];
        if (c) {
          bits += c * (lse - W[a * V + b]);
          n += c;
        }
      }
    }
    return bits / n / Math.LN2;
  }

  /** One Adam step on the gradient of the average cross-entropy over the pair counts C (n pairs in all). */
  private apply(C: ArrayLike<number>): number {
    const { V, W } = this;
    const P = this.probs();
    const g = new Float64Array(V * V);
    let n = 0;
    let loss = 0;
    const rs = new Float64Array(V);
    for (let a = 0; a < V; a++) for (let b = 0; b < V; b++) rs[a] += C[a * V + b];
    for (let a = 0; a < V; a++) n += rs[a];
    for (let a = 0; a < V; a++) {
      if (!rs[a]) continue;
      for (let b = 0; b < V; b++) {
        const i = a * V + b;
        g[i] = (rs[a] * P[i] - C[i]) / n;
        if (C[i]) loss -= C[i] * Math.log(P[i]);
      }
    }
    this.t++;
    const bc1 = 1 - Math.pow(this.b1, this.t);
    const bc2 = Math.sqrt(1 - Math.pow(this.b2, this.t));
    for (let i = 0; i < W.length; i++) {
      this.m[i] = this.b1 * this.m[i] + (1 - this.b1) * g[i];
      this.v[i] = this.b2 * this.v[i] + (1 - this.b2) * g[i] * g[i];
      W[i] -= (this.lr / bc1) * (this.m[i] / (Math.sqrt(this.v[i]) / bc2 + this.eps));
    }
    return loss / n / Math.LN2;
  }

  /** A step on all pairs of N; returns the loss before the step, in bits per character. */
  stepFull(N: ArrayLike<number>): number {
    return this.apply(N);
  }

  /** A step on `batch` pairs drawn from N with the cumulative counts `cum`; returns the batch loss in bits. */
  stepBatch(cum: Float64Array, batch: number, rand: () => number): number {
    const C = new Float64Array(this.V * this.V);
    const total = cum[cum.length - 1];
    for (let k = 0; k < batch; k++) {
      const u = rand() * total;
      let lo = 0;
      let hi = cum.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] > u) hi = mid;
        else lo = mid + 1;
      }
      C[lo]++;
    }
    return this.apply(C);
  }
}

export function cumulative(N: ArrayLike<number>): Float64Array {
  const c = new Float64Array(N.length);
  let s = 0;
  for (let i = 0; i < N.length; i++) {
    s += N[i];
    c[i] = s;
  }
  return c;
}
