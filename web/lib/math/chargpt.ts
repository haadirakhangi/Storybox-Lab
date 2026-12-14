/**
 * The character GPT of Notebook 2 (notebooks/char_gpt_model.py), forward pass only, in plain TypeScript, so that the
 * page can show the attention weights of every head for any text. Weights come from tools/export_char_gpt.py
 * (float16). Golden tests in chargpt.test.ts compare logits and attention with PyTorch.
 *
 *   x = tok_emb[ids] + pos_emb[0..T)
 *   for each block:  x = x + attn(ln1(x));  x = x + mlp(ln2(x))      (pre-LN, GELU MLP of width 4C)
 *   logits = head(ln_f(x))
 */

export type HeadStats = { layer: number; head: number; local: number; word: number; copy: number; dist: number };
export type Ablation = { variant: string; "bits/char": number; steps: number };
export type CharGPTMeta = {
  config: { vocab_size: number; context_length: number; d_model: number; n_layers: number; n_heads: number };
  chars: string;
  steps: number;
  val_bpc: number;
  minutes: number;
  tensors: { name: string; shape: number[]; offset: number }[];
  n_params: number;
  log: { step: number; minutes: number; train: number; val: number }[];
  heads: HeadStats[];
  ablations: Ablation[];
  measured: string;
};

export type CharGPT = { meta: CharGPTMeta; p: Record<string, Float32Array>; stoi: Map<string, number> };

/** IEEE half precision → single precision. */
export function f16ToF32(h: Uint16Array): Float32Array {
  const out = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) {
    const x = h[i];
    const s = x & 0x8000 ? -1 : 1;
    const e = (x >> 10) & 0x1f;
    const f = x & 0x3ff;
    out[i] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
  }
  return out;
}

export function loadCharGPT(meta: CharGPTMeta, buf: ArrayBuffer): CharGPT {
  const all = f16ToF32(new Uint16Array(buf));
  const p: Record<string, Float32Array> = {};
  for (const t of meta.tensors) p[t.name] = all.subarray(t.offset, t.offset + t.shape.reduce((a, b) => a * b, 1));
  return { meta, p, stoi: new Map([...meta.chars].map((c, i) => [c, i])) };
}

/** The ids of a text; characters outside the vocabulary are dropped (see `cleanText`). */
export const encode = (m: CharGPT, text: string) => [...text].filter((c) => m.stoi.has(c)).map((c) => m.stoi.get(c)!);
export const cleanText = (m: CharGPT, text: string) => [...text].filter((c) => m.stoi.has(c)).join("");

/** y (T × out) = x (T × in) · Wᵀ + b, with W stored as PyTorch does: (out × in). */
function linear(x: Float32Array, T: number, n: number, W: Float32Array, b: Float32Array, out: number): Float32Array {
  const y = new Float32Array(T * out);
  for (let t = 0; t < T; t++) {
    const xo = t * n;
    for (let o = 0; o < out; o++) {
      const wo = o * n;
      let s = b[o];
      for (let i = 0; i < n; i++) s += x[xo + i] * W[wo + i];
      y[t * out + o] = s;
    }
  }
  return y;
}

function layerNorm(x: Float32Array, T: number, C: number, g: Float32Array, b: Float32Array): Float32Array {
  const y = new Float32Array(T * C);
  for (let t = 0; t < T; t++) {
    let m = 0;
    for (let i = 0; i < C; i++) m += x[t * C + i];
    m /= C;
    let v = 0;
    for (let i = 0; i < C; i++) v += (x[t * C + i] - m) ** 2;
    const r = 1 / Math.sqrt(v / C + 1e-5);
    for (let i = 0; i < C; i++) y[t * C + i] = (x[t * C + i] - m) * r * g[i] + b[i];
  }
  return y;
}

/** erf, Abramowitz & Stegun 7.1.26 (error < 1.5e-7), for the exact GELU of F.gelu. */
function erf(x: number): number {
  const s = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}
const gelu = (x: number) => 0.5 * x * (1 + erf(x / Math.SQRT2));

/**
 * The forward pass. Returns the logits (T × vocab) and, per layer, the attention weights of all heads
 * (H × T × T, row t = where position t looks). Heads listed in `off` (as "layer-head") still compute their weights,
 * but their output is set to zero before W_O, as if the head were removed.
 */
export function forward(m: CharGPT, ids: number[], off: string[] = []): { logits: Float32Array; att: Float32Array[] } {
  const { d_model: C, n_layers, n_heads: H, vocab_size: V } = m.meta.config;
  const T = ids.length;
  const dh = C / H;
  const p = m.p;
  let x = new Float32Array(T * C);
  for (let t = 0; t < T; t++)
    for (let i = 0; i < C; i++) x[t * C + i] = p["tok_emb.weight"][ids[t] * C + i] + p["pos_emb.weight"][t * C + i];

  const att: Float32Array[] = [];
  for (let l = 0; l < n_layers; l++) {
    const P = (s: string) => p[`blocks.${l}.${s}`];
    // attention
    const h1 = layerNorm(x, T, C, P("ln1.weight"), P("ln1.bias"));
    const qkv = linear(h1, T, C, P("attn.qkv.weight"), P("attn.qkv.bias"), 3 * C);
    const A = new Float32Array(H * T * T);
    const y = new Float32Array(T * C);
    const scale = 1 / Math.sqrt(dh);
    for (let h = 0; h < H; h++) {
      const qo = h * dh;
      const ko = C + h * dh;
      const vo = 2 * C + h * dh;
      const silent = off.includes(`${l}-${h}`);
      for (let t = 0; t < T; t++) {
        const row = h * T * T + t * T;
        let mx = -Infinity;
        for (let s = 0; s <= t; s++) {
          let d = 0;
          for (let i = 0; i < dh; i++) d += qkv[t * 3 * C + qo + i] * qkv[s * 3 * C + ko + i];
          d *= scale;
          A[row + s] = d;
          if (d > mx) mx = d;
        }
        let z = 0;
        for (let s = 0; s <= t; s++) {
          const e = Math.exp(A[row + s] - mx);
          A[row + s] = e;
          z += e;
        }
        for (let s = 0; s <= t; s++) {
          const w = A[row + s] / z;
          A[row + s] = w;
          if (!silent) for (let i = 0; i < dh; i++) y[t * C + qo + i] += w * qkv[s * 3 * C + vo + i];
        }
      }
    }
    att.push(A);
    const a = linear(y, T, C, P("attn.proj.weight"), P("attn.proj.bias"), C);
    for (let i = 0; i < x.length; i++) x[i] += a[i];
    // MLP
    const h2 = layerNorm(x, T, C, P("ln2.weight"), P("ln2.bias"));
    const f = linear(h2, T, C, P("mlp.fc.weight"), P("mlp.fc.bias"), 4 * C);
    for (let i = 0; i < f.length; i++) f[i] = gelu(f[i]);
    const o = linear(f, T, 4 * C, P("mlp.proj.weight"), P("mlp.proj.bias"), C);
    const nx = new Float32Array(T * C);
    for (let i = 0; i < x.length; i++) nx[i] = x[i] + o[i];
    x = nx;
  }
  const hf = layerNorm(x, T, C, p["ln_f.weight"], p["ln_f.bias"]);
  return { logits: linear(hf, T, C, p["head.weight"], p["head.bias"], V), att };
}

/** Bits the model needs for every character after the first: −log2 p(next | everything before). */
export function bitsPerChar(logits: Float32Array, ids: number[], V: number): number[] {
  const out: number[] = [];
  for (let t = 0; t + 1 < ids.length; t++) {
    let mx = -Infinity;
    for (let v = 0; v < V; v++) mx = Math.max(mx, logits[t * V + v]);
    let z = 0;
    for (let v = 0; v < V; v++) z += Math.exp(logits[t * V + v] - mx);
    out.push((Math.log(z) + mx - logits[t * V + ids[t + 1]]) / Math.LN2);
  }
  return out;
}

/** The weights of one head as rows: att[layer][head·T·T + t·T + s]. */
export function headMatrix(att: Float32Array[], layer: number, head: number, T: number): number[][] {
  const A = att[layer];
  return Array.from({ length: T }, (_, t) => Array.from(A.subarray(head * T * T + t * T, head * T * T + t * T + T)));
}
