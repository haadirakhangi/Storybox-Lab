import { describe, expect, it } from "vitest";
import fx from "../../fixtures/attention.json";
import { attentionHead, averagingMatrix, causalScores, matmul, multiHead, selfAttentionModule, type Mat } from "./attention";

const close = (a: Mat | number[][][], b: Mat | number[][][], tol = 1e-4) => {
  const fa = (a as number[][]).flat(2) as number[];
  const fb = (b as number[][]).flat(2) as number[];
  expect(fa.length).toBe(fb.length);
  fa.forEach((v, i) => expect(Math.abs(v - fb[i])).toBeLessThan(tol * Math.max(1, Math.abs(fb[i]))));
};

describe("attention matches PyTorch (Notebook 2, Sections 3.1–3.4)", () => {
  const [Wq, Wk, Wv, Wo] = fx.W;
  it("the averaging matrix of Section 3.1", () => close(averagingMatrix(6), fx.avg, 1e-6));
  it("one head: scores, weights, output, and = scaled_dot_product_attention", () => {
    const h = attentionHead(fx.x, Wq, Wk, Wv);
    const masked = (m: Mat) => m.map((r, t) => r.map((v, s) => (s > t ? 0 : v)));
    close(masked(h.scores), masked(fx.one.scores.map((r) => r.map((v) => (v === null ? 0 : v)))));
    close(h.att, fx.one.att);
    close(h.out, fx.one.out);
    close(h.out, fx.one.fused);
  });
  for (const H of [1, 2, 4, 8]) {
    it(`multi-head attention with ${H} heads`, () => {
      const r = multiHead(fx.x, Wq, Wk, Wv, Wo, H);
      const ref = fx.heads[String(H) as "1" | "2" | "4" | "8"];
      close(r.out, ref.out);
      close(r.att, ref.att);
    });
  }
  it("CausalSelfAttention of char_gpt_model.py (with biases)", () => {
    const m = fx.module;
    const r = selfAttentionModule(fx.x, m.qkv_w, m.qkv_b, m.proj_w, m.proj_b, m.H);
    close(r.out, m.out);
    close(r.att, m.att);
  });
  it("masked scores are -Infinity", () => {
    const s = causalScores(matmul(fx.x, Wq), matmul(fx.x, Wk));
    expect(s[0][1]).toBe(-Infinity);
    expect(Number.isFinite(s[1][0])).toBe(true);
  });
});
