/**
 * The StoryBox tokenizer in the browser: GPT-2 style byte-level BPE, read from the tokenizer.json that
 * storybox/tokenizer.py (train_tokenizer, Hugging Face tokenizers) writes.
 *
 *   special tokens are split off first ("<|endoftext|>" …)
 *   pre-tokenizer: the GPT-2 regex, then every byte -> a printable character (bytes_to_unicode)
 *   model: merges applied by rank, lowest rank first
 *
 * Golden tests (bpe.test.ts) compare encode() with Python's tok.encode(...).ids.
 */

type TokenizerJson = {
  added_tokens: { id: number; content: string; special: boolean }[];
  model: { vocab: Record<string, number>; merges: (string | [string, string])[] };
};

const GPT2_SPLIT = /'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+/gu;

function bytesToUnicode(): string[] {
  const bs: number[] = [];
  for (let i = "!".charCodeAt(0); i <= "~".charCodeAt(0); i++) bs.push(i);
  for (let i = 0xa1; i <= 0xac; i++) bs.push(i);
  for (let i = 0xae; i <= 0xff; i++) bs.push(i);
  const cs = [...bs];
  let n = 0;
  for (let b = 0; b < 256; b++) {
    if (!bs.includes(b)) {
      bs.push(b);
      cs.push(256 + n);
      n++;
    }
  }
  const table = new Array<string>(256);
  bs.forEach((b, i) => (table[b] = String.fromCharCode(cs[i])));
  return table;
}

export class BpeTokenizer {
  private vocab: Map<string, number>;
  private idToToken: string[];
  private ranks: Map<string, number>;
  private byteEnc = bytesToUnicode();
  private byteDec: Map<string, number>;
  private special: { content: string; id: number }[];
  private specialRe: RegExp | null;
  private cache = new Map<string, number[]>();
  private utf8 = new TextEncoder();

  constructor(json: TokenizerJson) {
    this.vocab = new Map(Object.entries(json.model.vocab));
    this.idToToken = [];
    for (const [t, id] of this.vocab) this.idToToken[id] = t;
    this.special = json.added_tokens.map((t) => ({ content: t.content, id: t.id }));
    for (const s of this.special) this.idToToken[s.id] = s.content;
    this.ranks = new Map();
    json.model.merges.forEach((m, i) => {
      const [a, b] = typeof m === "string" ? m.split(" ") : m;
      this.ranks.set(`${a}\u0000${b}`, i);
    });
    this.byteDec = new Map(this.byteEnc.map((c, b) => [c, b]));
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    this.specialRe = this.special.length ? new RegExp(`(${this.special.map((s) => esc(s.content)).join("|")})`) : null;
  }

  get vocabSize(): number {
    return this.idToToken.length;
  }

  tokenId(content: string): number | undefined {
    return this.special.find((s) => s.content === content)?.id ?? this.vocab.get(content);
  }

  encode(text: string): number[] {
    const out: number[] = [];
    const parts = this.specialRe ? text.split(this.specialRe) : [text];
    for (const part of parts) {
      if (!part) continue;
      const sp = this.special.find((s) => s.content === part);
      if (sp) {
        out.push(sp.id);
        continue;
      }
      for (const m of part.matchAll(GPT2_SPLIT)) out.push(...this.encodeWord(m[0]));
    }
    return out;
  }

  private encodeWord(word: string): number[] {
    const cached = this.cache.get(word);
    if (cached) return cached;
    let parts = Array.from(this.utf8.encode(word), (b) => this.byteEnc[b]);
    while (parts.length > 1) {
      let best = -1;
      let bestRank = Infinity;
      for (let i = 0; i < parts.length - 1; i++) {
        const r = this.ranks.get(`${parts[i]}\u0000${parts[i + 1]}`);
        if (r !== undefined && r < bestRank) {
          bestRank = r;
          best = i;
        }
      }
      if (best < 0) break;
      const a = parts[best];
      const b = parts[best + 1];
      // merge every occurrence of the pair (a, b), left to right, as the reference implementation does
      const merged: string[] = [];
      for (let i = 0; i < parts.length; i++) {
        if (i < parts.length - 1 && parts[i] === a && parts[i + 1] === b) {
          merged.push(a + b);
          i++;
        } else merged.push(parts[i]);
      }
      parts = merged;
    }
    const ids = parts.map((p) => {
      const id = this.vocab.get(p);
      if (id === undefined) throw new Error(`token not in vocabulary: ${JSON.stringify(p)}`);
      return id;
    });
    if (this.cache.size < 20_000) this.cache.set(word, ids);
    return ids;
  }

  /** The bytes a token stands for (special tokens: their text). */
  tokenBytes(id: number): Uint8Array {
    const t = this.idToToken[id] ?? "";
    if (this.special.some((s) => s.id === id)) return this.utf8.encode(t);
    return Uint8Array.from(Array.from(t, (c) => this.byteDec.get(c) ?? 63));
  }

  decode(ids: number[]): string {
    const chunks = ids.map((id) => this.tokenBytes(id));
    const all = new Uint8Array(chunks.reduce((s, c) => s + c.length, 0));
    let o = 0;
    for (const c of chunks) {
      all.set(c, o);
      o += c.length;
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(all);
  }

  /** One token as text (an incomplete UTF-8 sequence shows as �). */
  tokenText(id: number): string {
    return new TextDecoder("utf-8", { fatal: false }).decode(this.tokenBytes(id));
  }
}
