/** Deterministic random numbers, so that every visitor (and the lecture) sees the same "random" vectors. */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal samples (Box–Muller). */
export function normals(n: number, seed: number): number[] {
  const rand = mulberry32(seed);
  const out: number[] = [];
  while (out.length < n) {
    const u = Math.max(rand(), 1e-12);
    const v = rand();
    const r = Math.sqrt(-2 * Math.log(u));
    out.push(r * Math.cos(2 * Math.PI * v));
    if (out.length < n) out.push(r * Math.sin(2 * Math.PI * v));
  }
  return out;
}

export function matrix(rows: number, cols: number, seed: number, scale = 1): number[][] {
  const flat = normals(rows * cols, seed);
  return Array.from({ length: rows }, (_, r) => flat.slice(r * cols, (r + 1) * cols).map((v) => v * scale));
}

export function matVec(W: number[][], x: number[]): number[] {
  return W.map((row) => row.reduce((s, w, j) => s + w * x[j], 0));
}
