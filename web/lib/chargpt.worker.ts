/**
 * Runs the character GPT (lib/math/chargpt.ts) off the main thread, so the page stays responsive while a text is
 * analysed (about 1 s for 150 characters). Loaded once per page by components/viz/chargpt/model.ts.
 */
import { bitsPerChar, encode, forward, loadCharGPT, type CharGPT, type CharGPTMeta } from "./math/chargpt";

type In = { type: "load"; meta: string; weights: string } | { type: "run"; id: number; text: string; off: string[] };

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<In>) => void) | null;
  postMessage: (msg: unknown, transfer?: Transferable[]) => void;
};
let model: CharGPT | null = null;

ctx.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "load") {
    try {
      const [meta, buf] = await Promise.all([
        fetch(msg.meta).then((r) => {
          if (!r.ok) throw new Error(`meta.json: ${r.status}`);
          return r.json() as Promise<CharGPTMeta>;
        }),
        fetch(msg.weights).then((r) => {
          if (!r.ok) throw new Error(`weights.bin: ${r.status}`);
          return r.arrayBuffer();
        }),
      ]);
      model = loadCharGPT(meta, buf);
      ctx.postMessage({ type: "ready" });
    } catch (err) {
      ctx.postMessage({ type: "error", message: String(err) });
    }
    return;
  }
  if (!model) return;
  const ids = encode(model, msg.text);
  const { logits, att } = forward(model, ids, msg.off);
  const bits = bitsPerChar(logits, ids, model.meta.config.vocab_size);
  ctx.postMessage({ type: "result", id: msg.id, att, bits }, att.map((a) => a.buffer));
};
