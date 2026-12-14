import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import fix from "../../fixtures/bigram.json";
import {
  NeuralBigram,
  bitsPerChar,
  coverage,
  crossEntropy,
  denseFromPairs,
  gdTrajectory,
  naiveSoftmax32,
  probRow,
  rankFrequency,
  softmax,
  unseen,
  type BigramData,
} from "./bigram";

const data = JSON.parse(readFileSync(join(__dirname, "../../public/data/bigram/bigram.json"), "utf8")) as BigramData;
const { V, N, M } = data;

describe("bigram model (Notebook 1, Sections 3–4)", () => {
  it("has the notebook's vocabulary", () => {
    expect(V).toBe(fix.V);
    expect(data.chars).toBe(fix.chars);
  });

  it("bits per character for several α match PyTorch", () => {
    for (const [al, ref] of Object.entries(fix.bpc)) expect(bitsPerChar(N, M, V, Number(al))).toBeCloseTo(ref as number, 9);
    expect(bitsPerChar(N, N, V, 1)).toBeCloseTo(fix.bpc_train, 9);
  });

  it("is infinite without smoothing, because of the unseen pairs", () => {
    expect(bitsPerChar(N, M, V, 0)).toBe(Infinity);
    expect(unseen(N, M)).toEqual({ kinds: fix.unseen, occurrences: fix.unseen_occ });
  });

  it("a short training text: train and validation bits for three α", () => {
    const N2 = denseFromPairs(data.prefixes["2000"].pairs, V);
    for (const [al, [tr, va]] of Object.entries(fix.bpc_2000)) {
      expect(bitsPerChar(N2, N2, V, Number(al))).toBeCloseTo(tr, 9);
      expect(bitsPerChar(N2, M, V, Number(al))).toBeCloseTo(va, 9);
    }
  });

  it("rows are distributions; 'q' is followed by 'u'", () => {
    const q = data.chars.indexOf("q");
    const p = probRow(N, V, q, 1);
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(data.chars[p.indexOf(Math.max(...p))]).toBe("u");
  });

  it("word coverage and the long tail", () => {
    for (const [k, ref] of Object.entries(fix.coverage)) expect(coverage(data.words.rle, Number(k), data.words.total)).toBeCloseTo(ref, 12);
    expect(data.words.distinct).toBe(fix.distinct);
    expect(data.words.once).toBe(fix.once);
    const rf = rankFrequency(data.words.rle);
    expect(rf[0]).toEqual({ r: 1, f: data.words.rle[0][0] });
    expect(rf[rf.length - 1].r).toBe(data.words.distinct);
  });
});

describe("optimisation (Notebook 1, Sections 5–6)", () => {
  it("gradient descent on (w − 3)² + 1 matches autograd", () => {
    for (const [lr, traj] of Object.entries(fix.gd)) {
      const t = gdTrajectory(Number(lr));
      traj.forEach((w, i) => expect(t[i]).toBeCloseTo(w, 6));
    }
  });

  it("softmax and cross-entropy match F.cross_entropy, also for large logits", () => {
    fix.softmax.logits.forEach((z, i) => {
      expect(crossEntropy(z, fix.softmax.targets[i])).toBeCloseTo(fix.softmax.ce[i], 10);
      softmax(z).forEach((p, j) => expect(p).toBeCloseTo(fix.softmax.probs[i][j], 10));
    });
    expect(naiveSoftmax32([100, 0, 50]).some(Number.isNaN)).toBe(true);
  });

  it("full-batch Adam on the counts follows PyTorch", () => {
    const nb = new NeuralBigram(V, 0.1);
    const losses = Array.from({ length: 40 }, () => nb.stepFull(N));
    fix.adam.loss.forEach((l, i) => expect(losses[i]).toBeCloseTo(l, 8));
    const q = data.chars.indexOf("q");
    fix.adam.W_q.forEach((w, b) => expect(nb.W[q * V + b]).toBeCloseTo(w, 6));
    expect(nb.bits(M)).toBeCloseTo(fix.adam.val, 8);
  });
});
