import { describe, expect, it } from "vitest";
import fixture from "../../fixtures/dedup.json";
import { NOTEBOOK_HASHER, agreement, canonical, exactHash, hash32, lshCandidates, lshProb, nearDuplicateClusters, shingles, signature } from "./dedup";

describe("dedup matches storybox/dedup.py", () => {
  for (const c of fixture.canonical) {
    it(`canonical and exact_hash of ${JSON.stringify(c.text.slice(0, 30))}`, () => {
      expect(canonical(c.text)).toBe(c.canonical);
      expect(exactHash(c.text)).toBe(c.exact_hash);
    });
  }
  it("hash32 (xxHash32)", () => {
    for (const c of fixture.hash32) expect(hash32(c.s)).toBe(c.h);
  });
  for (const c of fixture.shingles) {
    it(`shingles of ${JSON.stringify(c.text.slice(0, 30))}`, () => expect(shingles(c.text)).toEqual(c.hashes));
  }
  for (const c of fixture.signatures) {
    it(`MinHasher(128, seed 0).signature of ${JSON.stringify(c.text.slice(0, 30))}`, () => {
      expect(signature(NOTEBOOK_HASHER, shingles(c.text))).toEqual(c.sig);
    });
  }
  it("lsh_candidate_prob", () => {
    for (const c of fixture.prob) expect(lshProb(c.s, c.bands, c.rows)).toBeCloseTo(c.p, 12);
  });
  for (const [br, pairs] of Object.entries(fixture.lsh.candidates)) {
    const [b, r] = br.split("x").map(Number);
    it(`lsh_candidates and near_duplicate_clusters, b=${b}, r=${r}`, () => {
      expect(lshCandidates(fixture.lsh.signatures, b, r)).toEqual(pairs);
      expect(nearDuplicateClusters(fixture.lsh.signatures, b, r, 0.7)).toEqual(fixture.lsh.clusters[br as keyof typeof fixture.lsh.clusters]);
    });
  }
  it("the notebook's story: one name changed", () => {
    const [a, , c] = fixture.signatures;
    expect(agreement(a.sig, c.sig)).toBeGreaterThan(0.2);
    expect(agreement(a.sig, c.sig)).toBeLessThan(0.8);
  });
});
