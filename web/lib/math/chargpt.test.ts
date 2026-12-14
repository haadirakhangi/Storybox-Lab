import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import fx from "../../fixtures/chargpt.json";
import { bitsPerChar, encode, forward, headMatrix, loadCharGPT, type CharGPTMeta } from "./chargpt";

const dir = resolve(__dirname, "../../public/data/chargpt");
const meta = JSON.parse(readFileSync(resolve(dir, "meta.json"), "utf-8")) as CharGPTMeta;
const buf = readFileSync(resolve(dir, "weights.bin"));
const m = loadCharGPT(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

describe("the character GPT matches PyTorch (char_gpt_model.py, float16 weights)", () => {
  const ids = encode(m, fx.text);
  const t0 = performance.now();
  const { logits, att } = forward(m, ids);
  const ms = performance.now() - t0;
  const V = meta.config.vocab_size;

  it("loads every tensor", () => {
    expect(Object.keys(m.p).length).toBe(meta.tensors.length);
    expect(ids.length).toBe(fx.text.length);
  });
  it("logits", () => {
    let worst = 0;
    fx.logits.forEach((row, t) => row.forEach((v, j) => (worst = Math.max(worst, Math.abs(v - logits[t * V + j])))));
    expect(worst).toBeLessThan(2e-3);
  });
  it("bits per character", () => {
    const b = bitsPerChar(logits, ids, V);
    b.forEach((v, i) => expect(Math.abs(v - fx.bits[i])).toBeLessThan(1e-3));
  });
  for (const a of fx.att) {
    it(`attention weights of layer ${a.layer}, head ${a.head}`, () => {
      const M = headMatrix(att, a.layer, a.head, ids.length);
      a.w.forEach((row, t) => row.forEach((v, s) => expect(Math.abs(v - M[t][s])).toBeLessThan(1e-4)));
    });
  }
  it("with the copy heads switched off (output zeroed before W_O)", () => {
    const ids2 = encode(m, fx.off.text);
    const on = bitsPerChar(forward(m, ids2).logits, ids2, V);
    const off = bitsPerChar(forward(m, ids2, fx.off.heads).logits, ids2, V);
    on.forEach((v, i) => expect(Math.abs(v - fx.off.bits_on[i])).toBeLessThan(1e-3));
    off.forEach((v, i) => expect(Math.abs(v - fx.off.bits[i])).toBeLessThan(1e-3));
  });
  it("is fast enough for the browser", () => {
    console.log(`forward pass, ${ids.length} characters: ${ms.toFixed(0)} ms`);
    const long = encode(m, fx.text.repeat(4));
    const t1 = performance.now();
    forward(m, long);
    console.log(`forward pass, ${long.length} characters: ${(performance.now() - t1).toFixed(0)} ms`);
    expect(ms).toBeLessThan(5000);
  });
});
