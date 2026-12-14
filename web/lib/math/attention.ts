/**
 * Causal self-attention as in Notebook 2, Sections 3.1–3.4 (golden tests in attention.test.ts against PyTorch's
 * F.scaled_dot_product_attention and the CausalSelfAttention module of char_gpt_model.py).
 * Matrices are arrays of rows.
 */

export type Mat = number[][];

export function matmul(a: Mat, b: Mat): Mat {
  const n = a.length;
  const m = b[0].length;
  const k = b.length;
  const out: Mat = Array.from({ length: n }, () => new Array<number>(m).fill(0));
  for (let i = 0; i < n; i++)
    for (let p = 0; p < k; p++) {
      const x = a[i][p];
      if (x === 0) continue;
      const row = b[p];
      const o = out[i];
      for (let j = 0; j < m; j++) o[j] += x * row[j];
    }
  return out;
}

export const transpose = (a: Mat): Mat => a[0].map((_, j) => a.map((r) => r[j]));
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Softmax of one row; -Infinity entries get weight 0. */
export function softmax(row: number[]): number[] {
  const m = Math.max(...row);
  const e = row.map((v) => (v === -Infinity ? 0 : Math.exp(v - m)));
  const z = e.reduce((s, v) => s + v, 0);
  return e.map((v) => v / z);
}

/** Section 3.1: the lower-triangular averaging matrix, softmax of all-zero scores with the future masked. */
export function averagingMatrix(T: number, mask = true): Mat {
  return Array.from({ length: T }, (_, t) => softmax(Array.from({ length: T }, (_, s) => (mask && s > t ? -Infinity : 0))));
}

/** The scores q_t · k_s (divided by √d_h if `scale`), with the future (s > t) set to -∞. */
export function causalScores(q: Mat, k: Mat, scale = true): Mat {
  const dh = q[0].length;
  const f = scale ? 1 / Math.sqrt(dh) : 1;
  return q.map((qt, t) => k.map((ks, s) => (s > t ? -Infinity : dot(qt, ks) * f)));
}

/** causal_attention(q, k, v): scores, mask, softmax over the keys, weighted sum of the values. */
export function causalAttention(q: Mat, k: Mat, v: Mat, scale = true): { scores: Mat; att: Mat; out: Mat } {
  const scores = causalScores(q, k, scale);
  const att = scores.map(softmax);
  return { scores, att, out: matmul(att, v) };
}

/** attention_head(x, Wq, Wk, Wv) for one sequence x (T × C) and matrices of shape C × d_h. */
export function attentionHead(x: Mat, Wq: Mat, Wk: Mat, Wv: Mat) {
  const q = matmul(x, Wq);
  const k = matmul(x, Wk);
  const v = matmul(x, Wv);
  return { q, k, v, ...causalAttention(q, k, v) };
}

const cols = (W: Mat, from: number, to: number): Mat => W.map((r) => r.slice(from, to));

/** multi_head_batched(x, Wq, Wk, Wv, Wo, n_heads) for one sequence: head h uses columns h·d_h … (h+1)·d_h − 1. */
export function multiHead(x: Mat, Wq: Mat, Wk: Mat, Wv: Mat, Wo: Mat, H: number): { out: Mat; att: Mat[] } {
  const C = Wq[0].length;
  const dh = C / H;
  const heads = Array.from({ length: H }, (_, h) => attentionHead(x, cols(Wq, h * dh, (h + 1) * dh), cols(Wk, h * dh, (h + 1) * dh), cols(Wv, h * dh, (h + 1) * dh)));
  const concat = x.map((_, t) => heads.flatMap((hd) => hd.out[t]));
  return { out: matmul(concat, Wo), att: heads.map((hd) => hd.att) };
}

/**
 * CausalSelfAttention.forward of char_gpt_model.py for one sequence, with the PyTorch weights: nn.Linear stores
 * its weight as (out, in) and computes x Wᵀ + b. qkv: (3C × C), proj: (C × C).
 */
export function selfAttentionModule(x: Mat, qkvW: Mat, qkvB: number[], projW: Mat, projB: number[], H: number): { out: Mat; att: Mat[] } {
  const C = x[0].length;
  const lin = (inp: Mat, W: Mat, b: number[]) => matmul(inp, transpose(W)).map((r) => r.map((v, j) => v + b[j]));
  const qkv = lin(x, qkvW, qkvB);
  const q = qkv.map((r) => r.slice(0, C));
  const k = qkv.map((r) => r.slice(C, 2 * C));
  const v = qkv.map((r) => r.slice(2 * C));
  const dh = C / H;
  const heads = Array.from({ length: H }, (_, h) => causalAttention(cols(q, h * dh, (h + 1) * dh), cols(k, h * dh, (h + 1) * dh), cols(v, h * dh, (h + 1) * dh)));
  const y = x.map((_, t) => heads.flatMap((hd) => hd.out[t]));
  return { out: lin(y, projW, projB), att: heads.map((hd) => hd.att) };
}
