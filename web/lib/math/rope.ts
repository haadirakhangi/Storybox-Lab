/**
 * Rotary position embeddings, exactly as in storybox/model.py (NB4):
 *
 *   speeds_i  = 1 / theta ** (2 i / head_dim)                     i = 0 .. head_dim/2 - 1
 *   angles    = [m * speeds, m * speeds]                           ("rotate half" layout: pair i = dims i, i + d/2)
 *   rotate_half([x1, x2]) = [-x2, x1]
 *   apply_rope(x) = x * cos + rotate_half(x) * sin
 *
 * Golden tests (rope.test.ts) compare these functions with the Python originals.
 */

export type Vec = number[];

export const DEFAULT_THETA = 10_000;

/** One speed (radians per position) per pair: speeds[i] = theta^(-2i/headDim). */
export function ropeSpeeds(headDim: number, theta = DEFAULT_THETA): number[] {
  const half = headDim / 2;
  return Array.from({ length: half }, (_, i) => 1 / Math.pow(theta, (2 * i) / headDim));
}

/** The rows of rope_cos_sin for one position m: cos and sin of [m*speeds, m*speeds], each of length headDim. */
export function ropeRow(m: number, headDim: number, theta = DEFAULT_THETA): { cos: Vec; sin: Vec } {
  const angles = ropeSpeeds(headDim, theta).map((s) => m * s);
  const both = [...angles, ...angles];
  return { cos: both.map(Math.cos), sin: both.map(Math.sin) };
}

/** The full tables of rope_cos_sin: cos[m][j], sin[m][j] for m < maxLen. */
export function ropeCosSin(headDim: number, maxLen: number, theta = DEFAULT_THETA): { cos: Vec[]; sin: Vec[] } {
  const cos: Vec[] = [];
  const sin: Vec[] = [];
  for (let m = 0; m < maxLen; m++) {
    const r = ropeRow(m, headDim, theta);
    cos.push(r.cos);
    sin.push(r.sin);
  }
  return { cos, sin };
}

/** [x1, x2] -> [-x2, x1] (x1, x2: the two halves of x). */
export function rotateHalf(x: Vec): Vec {
  const h = x.length / 2;
  const x1 = x.slice(0, h);
  const x2 = x.slice(h);
  return [...x2.map((v) => -v), ...x1];
}

/** apply_rope for one vector: x * cos + rotate_half(x) * sin. */
export function applyRope(x: Vec, cos: Vec, sin: Vec): Vec {
  const r = rotateHalf(x);
  return x.map((v, j) => v * cos[j] + r[j] * sin[j]);
}

/** x rotated to position m. */
export function ropeAt(x: Vec, m: number, theta = DEFAULT_THETA): Vec {
  const { cos, sin } = ropeRow(m, x.length, theta);
  return applyRope(x, cos, sin);
}

export function dot(a: Vec, b: Vec): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** The attention score of query q at position m and key k at position n, with RoPE (NB4 rope_score). */
export function ropeScore(q: Vec, k: Vec, m: number, n: number, theta = DEFAULT_THETA): number {
  return dot(ropeAt(q, m, theta), ropeAt(k, n, theta));
}

/** The contribution of pair i alone to the RoPE score (the score is the sum over all pairs). */
export function pairScore(q: Vec, k: Vec, m: number, n: number, i: number, theta = DEFAULT_THETA): number {
  const h = q.length / 2;
  const qr = ropeAt(q, m, theta);
  const kr = ropeAt(k, n, theta);
  return qr[i] * kr[i] + qr[i + h] * kr[i + h];
}

/** The 2-D pair i of a vector in the rotate-half layout: (x_i, x_{i+d/2}). */
export function pairOf(x: Vec, i: number): [number, number] {
  const h = x.length / 2;
  return [x[i], x[i + h]];
}

/** Rotate a 2-D point by angle phi: (a cos - b sin, b cos + a sin), the formula of NB4 §1.2. */
export function rotate2(p: [number, number], phi: number): [number, number] {
  const [a, b] = p;
  return [a * Math.cos(phi) - b * Math.sin(phi), b * Math.cos(phi) + a * Math.sin(phi)];
}

/**
 * A sinusoidal absolute position vector (Vaswani et al.), the stand-in for a learned position embedding in the
 * comparison "add a position vector instead of rotating": in this scheme the score depends on m and n separately.
 */
export function sinusoidalPosition(m: number, dim: number, scale = 1): Vec {
  const out: Vec = new Array(dim).fill(0);
  for (let i = 0; i < dim / 2; i++) {
    const w = 1 / Math.pow(10_000, (2 * i) / dim);
    out[2 * i] = scale * Math.sin(m * w);
    out[2 * i + 1] = scale * Math.cos(m * w);
  }
  return out;
}

export function add(a: Vec, b: Vec): Vec {
  return a.map((v, i) => v + b[i]);
}

/** Angle wrapped to (-pi, pi]. */
export function wrapAngle(phi: number): number {
  let a = ((phi + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  if (a === -Math.PI) a = Math.PI;
  return a;
}
