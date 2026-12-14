import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/rope.json";
import { mulberry32, normals } from "./random";
import { applyRope, ropeRow, ropeScore, ropeSpeeds, rotate2, rotateHalf, pairOf, pairScore, ropeAt } from "./rope";

// Python computes the tables in float32: angles up to 127 rad carry ~1e-5 rounding, hence the tolerance.
const close = (a: number[], b: number[], tol = 2e-4) => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol * Math.max(1, Math.abs(b[i]))));
};

describe("RoPE matches storybox/model.py", () => {
  for (const c of fixture.cases) {
    describe(`head_dim ${c.head_dim}, theta ${c.theta}`, () => {
      it("speeds", () => close(ropeSpeeds(c.head_dim, c.theta), c.speeds, 1e-6));
      it("rotate_half", () => close(rotateHalf(c.q), c.rotate_half_q, 1e-9));
      for (const r of c.rows) {
        it(`rope_cos_sin row ${r.m} and apply_rope`, () => {
          const row = ropeRow(r.m, c.head_dim, c.theta);
          close(row.cos, r.cos);
          close(row.sin, r.sin);
          close(applyRope(c.q, row.cos, row.sin), r.rope_q);
        });
      }
      for (const s of c.scores) {
        it(`score m=${s.m} n=${s.n}`, () => {
          expect(Math.abs(ropeScore(c.q, c.k, s.m, s.n, c.theta) - s.score)).toBeLessThan(2e-3 * Math.max(1, Math.abs(s.score)));
        });
      }
    });
  }
});

describe("RoPE properties", () => {
  const rand = mulberry32(7);
  it("the score depends only on the distance (shared shift leaves it unchanged)", () => {
    for (let trial = 0; trial < 200; trial++) {
      const d = [8, 16, 64][trial % 3];
      const v = normals(2 * d, trial + 1);
      const q = v.slice(0, d);
      const k = v.slice(d);
      const m = Math.floor(rand() * 400);
      const n = Math.floor(rand() * 400);
      const shift = Math.floor(rand() * 300);
      const a = ropeScore(q, k, m, n);
      const b = ropeScore(q, k, m + shift, n + shift);
      expect(Math.abs(a - b)).toBeLessThan(1e-9 * Math.max(1, Math.abs(a)) + 1e-9);
    }
  });
  it("apply_rope rotates every pair by m * speed_i (the 2-D formula of NB4 §1.2)", () => {
    const x = normals(8, 3);
    const m = 13;
    const speeds = ropeSpeeds(8);
    const out = ropeAt(x, m);
    for (let i = 0; i < 4; i++) {
      const [a, b] = rotate2(pairOf(x, i), m * speeds[i]);
      expect(out[i]).toBeCloseTo(a, 12);
      expect(out[i + 4]).toBeCloseTo(b, 12);
    }
  });
  it("the score is the sum of the pair contributions", () => {
    const q = normals(16, 11);
    const k = normals(16, 12);
    const total = Array.from({ length: 8 }, (_, i) => pairScore(q, k, 30, 21, i)).reduce((s, v) => s + v, 0);
    expect(total).toBeCloseTo(ropeScore(q, k, 30, 21), 10);
  });
  it("rotation keeps the length", () => {
    const x = normals(64, 5);
    const n0 = Math.hypot(...x);
    expect(Math.hypot(...ropeAt(x, 311))).toBeCloseTo(n0, 10);
  });
});
