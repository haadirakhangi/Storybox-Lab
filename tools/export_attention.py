"""Golden fixtures for the attention page (Notebook 2, Sections 3.1-3.4): web/fixtures/attention.json.

    python export_attention.py --storybox ../../storybox_start/storybox

The reference is PyTorch itself (F.scaled_dot_product_attention with is_causal=True, and the CausalSelfAttention
module of notebooks/char_gpt_model.py), so the website is checked against the course's model code, not against a
copy of the notebook solutions.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "fixtures" / "attention.json"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True)
    a = ap.parse_args()
    sys.path.insert(0, str(a.storybox / "notebooks"))
    import torch
    import torch.nn.functional as F
    from char_gpt_model import CausalSelfAttention, GPTConfig

    torch.manual_seed(0)
    L = lambda t: t.tolist()  # noqa: E731
    T, C = 6, 16
    x = torch.randn(T, C)
    W = [torch.randn(C, C) / 4 for _ in range(4)]  # W_Q, W_K, W_V, W_O as in Section 3.3

    # Section 3.1: the averaging matrix
    avg = torch.softmax(torch.zeros(T, T).masked_fill(torch.tril(torch.ones(T, T)) == 0, float("-inf")), dim=-1)

    # one head of size C, explicit and fused
    q, k, v = x @ W[0], x @ W[1], x @ W[2]
    scores = q @ k.T / math.sqrt(C)
    att = torch.softmax(scores.masked_fill(torch.tril(torch.ones(T, T, dtype=torch.bool)) == 0, float("-inf")), -1)
    fused = F.scaled_dot_product_attention(q[None], k[None], v[None], is_causal=True)[0]

    # multi-head (batched as in Section 3.4), H = 4, with the fused kernel per head
    heads = {}
    for H in (1, 2, 4, 8):
        dh = C // H
        qh, kh, vh = (m.view(T, H, dh).transpose(0, 1) for m in (q, k, v))  # (H, T, dh)
        y = F.scaled_dot_product_attention(qh, kh, vh, is_causal=True)
        att_h = torch.softmax((qh @ kh.transpose(-2, -1) / math.sqrt(dh)).masked_fill(
            torch.tril(torch.ones(T, T, dtype=torch.bool)) == 0, float("-inf")), -1)
        heads[str(H)] = {"out": L(y.transpose(0, 1).reshape(T, C) @ W[3]), "att": L(att_h)}

    # the module of the character GPT, random weights (biases included)
    cfg = GPTConfig(vocab_size=10, context_length=8, d_model=C, n_layers=1, n_heads=4, fused_attention=False)
    mod = CausalSelfAttention(cfg)
    with torch.no_grad():
        for p in mod.parameters():
            p.normal_(0, 0.3)
        mod.keep_att = True
        y_mod = mod(x[None])[0]

    fx = {
        "x": L(x), "W": [L(w) for w in W], "avg": L(avg),
        "one": {"scores": L(scores), "att": L(att), "out": L(att @ v), "fused": L(fused)},
        "heads": heads,
        "module": {"H": 4, "qkv_w": L(mod.qkv.weight), "qkv_b": L(mod.qkv.bias), "proj_w": L(mod.proj.weight),
                   "proj_b": L(mod.proj.bias), "out": L(y_mod), "att": L(mod.att[0])},
    }
    OUT.write_text(json.dumps(fx), encoding="utf-8")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
