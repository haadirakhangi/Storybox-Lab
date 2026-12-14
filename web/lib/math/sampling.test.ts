import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/sampling.json";
import { atLeastOnce, entropyBits, nucleusSize, samplingProbs, softmax, tailMass } from "./sampling";

describe("sampling matches storybox/generate.py (sample_next, top_p_filter)", () => {
  for (const c of fixture.cases) {
    it(`temperature ${c.temperature}, top_k ${c.top_k}, top_p ${c.top_p}`, () => {
      const p = samplingProbs(fixture.logits, { temperature: c.temperature, topK: c.top_k, topP: c.top_p });
      expect(p.length).toBe(c.probs.length);
      p.forEach((v, i) => expect(Math.abs(v - c.probs[i])).toBeLessThan(1e-6));
      // the same tokens are kept (non-zero)
      p.forEach((v, i) => expect(v > 0).toBe(c.probs[i] > 0));
    });
  }
});

describe("sampling helpers", () => {
  it("temperature 0 is greedy", () => {
    const p = samplingProbs([1, 3, 2], { temperature: 0 });
    expect(p).toEqual([0, 1, 0]);
  });
  it("dividing logits by tau equals p^(1/tau), renormalised (NB1)", () => {
    const logits = [2.0, 0.5, -1.0, 1.2];
    const tau = 0.6;
    const p = softmax(logits);
    const viaPower = p.map((v) => Math.pow(v, 1 / tau));
    const z = viaPower.reduce((s, v) => s + v, 0);
    samplingProbs(logits, { temperature: tau }).forEach((v, i) => expect(v).toBeCloseTo(viaPower[i] / z, 12));
  });
  it("entropy, tail mass, nucleus size", () => {
    expect(entropyBits([0.25, 0.25, 0.25, 0.25])).toBeCloseTo(2, 12);
    expect(tailMass([0.5, 0.3, 0.2], 2)).toBeCloseTo(0.2, 12);
    expect(nucleusSize([0.5, 0.3, 0.2], 0.8)).toBe(2);
    expect(atLeastOnce([0.1, 0.1])).toBeCloseTo(0.19, 12);
  });
});
