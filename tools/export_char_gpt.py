"""Export the trained character GPT of Notebook 2 for the "trained heads" page (runs in the browser, no GPU needed).

    python export_char_gpt.py --storybox ../../storybox_start/storybox --run ../../storybox_nb2_runs

Writes
  web/public/data/chargpt/weights.bin   all parameters as float16, in the order of meta.json "tensors"
  web/public/data/chargpt/meta.json     config, vocabulary, result, training curve, head statistics, reference ablations
  web/fixtures/chargpt.json             golden values: PyTorch with the same float16-rounded weights
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent.parent / "web"
FIXTURE_TEXT = "Tom and Sue went to the park. Tom saw a dog."
NAME_TEXTS = [
    "Once upon a time, there was a girl named Zorbina. Zorbina liked to play outside.",
    "Tim had a pet frog called Blixo. Every day Blixo jumped in the pond.",
    "There was a boy named Quarn and a dog named Fesk. Quarn and Fesk were best friends.",
]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True)
    ap.add_argument("--run", type=Path, required=True, help="folder with final.pt, result.json, log.jsonl")
    a = ap.parse_args()
    sys.path.insert(0, str(a.storybox / "notebooks"))
    sys.path.insert(0, str(a.storybox))
    import torch
    from char_gpt_model import GPT, GPTConfig
    from storybox.checks.nb2 import REFERENCE_ABLATIONS

    ck = torch.load(a.run / "final.pt", map_location="cpu", weights_only=False)
    cfg = dict(ck["config"])
    cfg["fused_attention"] = False
    model = GPT(GPTConfig(**cfg))
    model.load_state_dict(ck["model"])
    model.eval()
    chars = ck["chars"]
    stoi = {c: i for i, c in enumerate(chars)}

    # the browser uses float16 weights: round them here too, so that the fixtures test the same model
    tensors, blobs, offset = [], [], 0
    with torch.no_grad():
        for name, p in model.state_dict().items():
            h = p.detach().cpu().numpy().astype(np.float16)
            p.copy_(torch.from_numpy(h.astype(np.float32)))
            tensors.append({"name": name, "shape": list(h.shape), "offset": offset})
            blobs.append(h.tobytes())
            offset += h.size
    for blk in model.blocks:
        blk.attn.keep_att = True

    def run(text: str):
        idx = torch.tensor([[stoi[c] for c in text]])
        with torch.no_grad():
            logits = model(idx)[0]
        att = torch.stack([blk.attn.att[0] for blk in model.blocks])  # (L, H, T, T)
        bits = (torch.log_softmax(logits[:-1], -1)[torch.arange(len(text) - 1), idx[0, 1:]] / -math.log(2))
        return logits, att, bits

    # --- what every head does, measured on validation text ------------------------------------------------------------
    val = [json.loads(line)["text"] for line in open(a.storybox / "data" / "char" / "val.jsonl", encoding="utf-8")]
    stream = "".join(c for c in "".join(s + "|" for s in val[:400]) if c in stoi)
    L, H = cfg["n_layers"], cfg["n_heads"]
    local = torch.zeros(L, H)
    word = torch.zeros(L, H)
    dist = torch.zeros(L, H)
    n_win = 40
    for w in range(n_win):
        text = stream[w * 300: w * 300 + 256]
        _, A, _ = run(text)
        T = len(text)
        t = torch.arange(T)
        back = (t[:, None] - t[None, :]).clamp(min=0).float()
        local += (A * ((back >= 1) & (back <= 3)).float()).sum(-1)[:, :, 4:].mean(-1)
        dist += (A * back).sum(-1)[:, :, 4:].mean(-1)
        last, rows, cols = -1, [], []
        for i, c in enumerate(text):
            if last >= 0 and c != " ":
                rows.append(i)
                cols.append(last)
            if c == " ":
                last = i
        word += A[:, :, rows, cols].mean(-1)
    local, word, dist = local / n_win, word / n_win, dist / n_win
    copy, n = torch.zeros(L, H), 0
    for text in NAME_TEXTS:
        _, A, _ = run(text)
        words = [x.strip(".,") for x in text.split()]
        for nm in {x for x in words if words.count(x) > 1 and x[0].isupper() and len(x) > 3}:
            occ = [i for i in range(len(text)) if text.startswith(nm, i)]
            for p in occ[1:]:
                for k in range(len(nm) - 1):
                    copy += A[:, :, p + k, occ[0] + k + 1]
                    n += 1
    copy /= n
    heads = [
        {"layer": l, "head": h, "local": round(local[l, h].item(), 3), "word": round(word[l, h].item(), 3),
         "copy": round(copy[l, h].item(), 3), "dist": round(dist[l, h].item(), 1)}
        for l in range(L) for h in range(H)
    ]

    result = json.loads((a.run / "result.json").read_text())
    log = [json.loads(x) for x in (a.run / "log.jsonl").read_text().splitlines() if x.strip()]
    log = [{"step": r["step"], "minutes": round(r["minutes"], 3), "train": round(r["train_bpc"], 4), "val": round(r["val_bpc"], 4)}
           for i, r in enumerate(log) if i % 2 == 0 or i == len(log) - 1]
    meta = {
        "config": {k: cfg[k] for k in ("vocab_size", "context_length", "d_model", "n_layers", "n_heads")},
        "chars": "".join(chars),
        "steps": result["steps"], "val_bpc": result["val_bpc"], "minutes": result["args"]["minutes"],
        "tensors": tensors, "n_params": offset, "log": log, "heads": heads,
        "ablations": REFERENCE_ABLATIONS,
        "measured": f"local / word / dist: {n_win} windows of 256 validation characters; copy: {len(NAME_TEXTS)} texts with a repeated made-up name",
    }
    out = WEB / "public" / "data" / "chargpt"
    out.mkdir(parents=True, exist_ok=True)
    (out / "weights.bin").write_bytes(b"".join(blobs))
    (out / "meta.json").write_text(json.dumps(meta), encoding="utf-8")

    logits, att, bits = run(FIXTURE_TEXT)
    pick = [(0, 0), (1, 3), (2, 5), (5, 7)]
    fx = {
        "text": FIXTURE_TEXT,
        "logits": [[round(v, 5) for v in row] for row in logits.tolist()],
        "bits": [round(v, 5) for v in bits.tolist()],
        "att": [{"layer": l, "head": h, "w": [[round(v, 6) for v in r] for r in att[l, h].tolist()]} for l, h in pick],
    }
    # the same with two heads switched off: their output is set to zero before W_O (attn.proj)
    off = [(5, 7), (5, 3)]
    dh = cfg["d_model"] // cfg["n_heads"]

    def silence(heads):
        def hook(_module, inputs):
            (y,) = inputs
            y = y.clone()
            for h in heads:
                y[..., h * dh:(h + 1) * dh] = 0
            return (y,)
        return hook

    handles = [model.blocks[l].attn.proj.register_forward_pre_hook(silence([h for ll, h in off if ll == l])) for l in {l for l, _ in off}]
    _, _, bits_off = run(NAME_TEXTS[0])
    for hd in handles:
        hd.remove()
    _, _, bits_on = run(NAME_TEXTS[0])
    fx["off"] = {"text": NAME_TEXTS[0], "heads": [f"{l}-{h}" for l, h in off],
                 "bits": [round(v, 5) for v in bits_off.tolist()], "bits_on": [round(v, 5) for v in bits_on.tolist()]}
    (WEB / "fixtures" / "chargpt.json").write_text(json.dumps(fx), encoding="utf-8")
    print(f"{offset / 1e6:.2f}M parameters, {offset * 2 / 1e6:.1f} MB float16; val {result['val_bpc']:.3f} bits/char")
    for k in ("word", "copy", "local"):
        top = sorted(heads, key=lambda x: -x[k])[:3]
        print(k, [(f"L{x['layer']}H{x['head']}", x[k]) for x in top])
    print("fixture bits/char on the sentence: %.3f" % bits.mean().item())


if __name__ == "__main__":
    main()
