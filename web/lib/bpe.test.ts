import { describe, expect, it } from "vitest";
import fixture from "../fixtures/bpe.json";
import tokenizer from "../fixtures/tokenizer.json";
import { BpeTokenizer } from "./bpe";

const tok = new BpeTokenizer(tokenizer as never);

describe("BPE matches storybox's tokenizer (Hugging Face tokenizers)", () => {
  for (const c of fixture.cases) {
    it(`encode ${JSON.stringify(c.text).slice(0, 50)}`, () => {
      expect(tok.encode(c.text)).toEqual(c.ids);
    });
    it(`decode ${JSON.stringify(c.text).slice(0, 50)}`, () => {
      expect(tok.decode(c.ids)).toEqual(c.decoded);
    });
  }
});
