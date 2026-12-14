/**
 * storybox/dedup.py in TypeScript, number for number (golden tests in dedup.test.ts): the canonical form, the exact
 * hash (MD5), the shingle hashes (xxHash32 of word 5-grams), MinHash signatures with the notebook's 128 hash
 * functions, the LSH candidate probability, LSH candidate pairs and the clusters.
 */

import params from "./minhashParams.json";
import { mulberry32 } from "./random";

// --- canonical form and exact hash ---------------------------------------------------------------------------------

/** canonical(): lower case, every character that is not a-z, 0-9 or whitespace becomes a space, whitespace collapsed. */
export function canonical(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const enc = new TextEncoder();

/** exact_hash(): the MD5 of the canonical form, as 32 hex digits. */
export function exactHash(text: string): string {
  return md5Hex(enc.encode(canonical(text)));
}

// --- xxHash32 (hash32) ---------------------------------------------------------------------------------------------

const P1 = 0x9e3779b1;
const P2 = 0x85ebca77;
const P3 = 0xc2b2ae3d;
const P4 = 0x27d4eb2f;
const P5 = 0x165667b1;
const rotl = (x: number, r: number) => ((x << r) | (x >>> (32 - r))) >>> 0;
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const round = (acc: number, lane: number) => Math.imul(rotl((acc + Math.imul(lane, P2)) >>> 0, 13), P1) >>> 0;

/** xxHash32 of some bytes (seed 0), as xxhash.xxh32_intdigest computes it. */
export function xxh32(b: Uint8Array, seed = 0): number {
  const n = b.length;
  let i = 0;
  let h: number;
  if (n >= 16) {
    let v1 = (seed + P1 + P2) >>> 0;
    let v2 = (seed + P2) >>> 0;
    let v3 = seed >>> 0;
    let v4 = (seed - P1) >>> 0;
    for (; i <= n - 16; i += 16) {
      v1 = round(v1, u32(b, i));
      v2 = round(v2, u32(b, i + 4));
      v3 = round(v3, u32(b, i + 8));
      v4 = round(v4, u32(b, i + 12));
    }
    h = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) >>> 0;
  } else {
    h = (seed + P5) >>> 0;
  }
  h = (h + n) >>> 0;
  for (; i <= n - 4; i += 4) h = Math.imul(rotl((h + Math.imul(u32(b, i), P3)) >>> 0, 17), P4) >>> 0;
  for (; i < n; i++) h = Math.imul(rotl((h + Math.imul(b[i], P5)) >>> 0, 11), P1) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, P2) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, P3) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** hash32(s): xxHash32 of the UTF-8 bytes of a string. */
export const hash32 = (s: string) => xxh32(enc.encode(s));

// --- shingles and Jaccard ------------------------------------------------------------------------------------------

/** The word n-grams of the canonical text (a single one for texts shorter than n words), in text order. */
export function shingleTexts(text: string, n = 5): string[] {
  const words = canonical(text).split(" ").filter(Boolean);
  if (words.length < n) return [words.join(" ")];
  const out: string[] = [];
  for (let i = 0; i + n <= words.length; i++) out.push(words.slice(i, i + n).join(" "));
  return out;
}

/** shingles(): the sorted distinct hash32 values of the shingles. */
export function shingles(text: string, n = 5): number[] {
  return [...new Set(shingleTexts(text, n).map(hash32))].sort((a, b) => a - b);
}

/** |A ∩ B| / |A ∪ B| for two sorted arrays of distinct numbers. */
export function jaccard(a: number[], b: number[]): number {
  let i = 0;
  let j = 0;
  let both = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      both++;
      i++;
      j++;
    } else if (a[i] < b[j]) i++;
    else j++;
  }
  const union = a.length + b.length - both;
  return union ? both / union : 1;
}

// --- MinHash -------------------------------------------------------------------------------------------------------

/** k hash functions h_i(x) = ((a_i x + b_i) mod 2^64) >> 32, a_i and b_i split into 32-bit halves. */
export type Hasher = { k: number; aHi: Uint32Array; aLo: Uint32Array; bHi: Uint32Array; bLo: Uint32Array };

function fromBig(a: bigint[], b: bigint[]): Hasher {
  const M = BigInt(0xffffffff);
  const S = BigInt(32);
  const k = a.length;
  const h: Hasher = { k, aHi: new Uint32Array(k), aLo: new Uint32Array(k), bHi: new Uint32Array(k), bLo: new Uint32Array(k) };
  for (let i = 0; i < k; i++) {
    h.aHi[i] = Number(a[i] >> S);
    h.aLo[i] = Number(a[i] & M);
    h.bHi[i] = Number(b[i] >> S);
    h.bLo[i] = Number(b[i] & M);
  }
  return h;
}

/** dedup.MinHasher(num_perm=128, seed=0): the 128 hash functions of the notebook. */
export const NOTEBOOK_HASHER: Hasher = fromBig(params.a.map(BigInt), params.b.map(BigInt));

/** Other random hash functions of the same kind (a odd), for "draw new hash functions". Not numpy's generator. */
export function randomHasher(seed: number, k = 128): Hasher {
  const r = mulberry32(seed);
  const w = () => Math.floor(r() * 4294967296) >>> 0;
  const h: Hasher = { k, aHi: new Uint32Array(k), aLo: new Uint32Array(k), bHi: new Uint32Array(k), bLo: new Uint32Array(k) };
  for (let i = 0; i < k; i++) {
    h.aHi[i] = w();
    h.aLo[i] = w() | 1;
    h.bHi[i] = w();
    h.bLo[i] = w();
  }
  return h;
}

/** h_i(x) for one hash function: the upper 32 bits of (a x + b) mod 2^64, with exact double arithmetic. */
export function hashOne(h: Hasher, i: number, x: number): number {
  const aLo = h.aLo[i];
  const p1 = (aLo & 0xffff) * x; // < 2^48
  const p2 = (aLo >>> 16) * x; // < 2^48: aLo * x = p2 * 2^16 + p1
  const t = p1 + (p2 % 65536) * 65536 + h.bLo[i]; // the low 32 bits of the sum, plus carries (< 2^50)
  const carry = Math.floor(t / 4294967296);
  const hi = Math.floor(p2 / 65536) + carry + h.bHi[i] + (Math.imul(h.aHi[i], x) >>> 0);
  return hi % 4294967296;
}

/** MinHasher.signature(): for every hash function, the minimum over the shingle hashes. */
export function signature(h: Hasher, shingleHashes: number[]): number[] {
  const out = new Array<number>(h.k);
  for (let i = 0; i < h.k; i++) {
    let m = Infinity;
    for (const x of shingleHashes) {
      const v = hashOne(h, i, x);
      if (v < m) m = v;
    }
    out[i] = m;
  }
  return out;
}

/** The share of equal entries of two signatures (minhash_similarity of the notebook). */
export function agreement(a: number[], b: number[]): number {
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
}

// --- LSH -----------------------------------------------------------------------------------------------------------

/** lsh_candidate_prob(): 1 - (1 - s^rows)^bands. */
export const lshProb = (s: number, bands: number, rows: number) => 1 - Math.pow(1 - Math.pow(s, rows), bands);

/** For each band: do the two signatures agree on all its rows? */
export function bandMatches(a: number[], b: number[], bands: number, rows: number): boolean[] {
  return Array.from({ length: bands }, (_, band) => {
    for (let i = band * rows; i < (band + 1) * rows; i++) if (a[i] !== b[i]) return false;
    return true;
  });
}

/** lsh_candidates(): pairs [first member, other member] of every bucket of every band, sorted. */
export function lshCandidates(sigs: number[][], bands: number, rows: number): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (let band = 0; band < bands; band++) {
    const buckets = new Map<string, number[]>();
    sigs.forEach((s, i) => {
      const key = s.slice(band * rows, (band + 1) * rows).join(",");
      const m = buckets.get(key);
      if (m) m.push(i);
      else buckets.set(key, [i]);
    });
    for (const members of buckets.values()) {
      for (const j of members.slice(1)) {
        const id = `${members[0]},${j}`;
        if (!seen.has(id)) {
          seen.add(id);
          out.push([members[0], j]);
        }
      }
    }
  }
  return out.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
}

/** near_duplicate_clusters(): candidates verified by signature agreement ≥ threshold, merged with union-find. */
export function nearDuplicateClusters(sigs: number[][], bands: number, rows: number, threshold = 0.7): number[] {
  const parent = sigs.map((_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) {
      const nx = parent[x];
      parent[x] = r;
      x = nx;
    }
    return r;
  };
  for (const [i, j] of lshCandidates(sigs, bands, rows)) {
    if (agreement(sigs[i], sigs[j]) >= threshold) {
      const ri = find(i);
      const rj = find(j);
      if (ri !== rj) parent[Math.max(ri, rj)] = Math.min(ri, rj);
    }
  }
  return sigs.map((_, i) => find(i));
}

// --- MD5 (for exact_hash) ------------------------------------------------------------------------------------------

const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);

export function md5Hex(msg: Uint8Array): string {
  const len = msg.length;
  const padded = new Uint8Array((((len + 8) >> 6) + 1) * 64);
  padded.set(msg);
  padded[len] = 0x80;
  const bits = len * 8;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, bits >>> 0, true);
  dv.setUint32(padded.length - 4, Math.floor(bits / 4294967296), true);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  for (let off = 0; off < padded.length; off += 64) {
    const M = Array.from({ length: 16 }, (_, i) => dv.getUint32(off + 4 * i, true));
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rotl(F, S[i])) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }
  return [a0, b0, c0, d0].map((w) => Array.from({ length: 4 }, (_, i) => ((w >>> (8 * i)) & 0xff).toString(16).padStart(2, "0")).join("")).join("");
}
