"""Golden fixtures: what the storybox code computes, for the TypeScript tests of the website (web/lib/math/*.test.ts).

    python make_fixtures.py --storybox ../../storybox_start/storybox

Uses the package functions themselves (rope_cos_sin, rotate_half, apply_rope, top_p_filter) and the documented
steps of sample_next, so that every number on the website is the number the course code produces.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "web" / "fixtures"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True)
    ap.add_argument("--tokenizer", type=Path, help="a tokenizer.json written by storybox (for the BPE fixtures)")
    a = ap.parse_args()
    sys.path.insert(0, str(a.storybox))
    import torch
    from storybox import model as M
    from storybox.generate import top_p_filter

    torch.manual_seed(0)
    OUT.mkdir(parents=True, exist_ok=True)

    # --- RoPE ------------------------------------------------------------------------------------------------------
    rope = {"cases": []}
    for head_dim, theta in [(8, 10_000.0), (64, 10_000.0), (16, 500.0)]:
        cos, sin = M.rope_cos_sin(head_dim, 128, theta)
        speeds = (1.0 / theta ** (2 * torch.arange(head_dim // 2).float() / head_dim)).tolist()
        q, k = torch.randn(head_dim), torch.randn(head_dim)
        rows = [0, 1, 5, 37, 127]
        scores = []
        for m, n in [(5, 2), (40, 37), (5, 4), (127, 0), (60, 60), (20, 35)]:
            score = float(M.apply_rope(q, cos[m], sin[m]) @ M.apply_rope(k, cos[n], sin[n]))
            scores.append({"m": m, "n": n, "score": score})
        rope["cases"].append({
            "head_dim": head_dim, "theta": theta, "speeds": speeds,
            "q": q.tolist(), "k": k.tolist(),
            "rotate_half_q": M.rotate_half(q).tolist(),
            "rows": [{"m": m, "cos": cos[m].tolist(), "sin": sin[m].tolist(),
                      "rope_q": M.apply_rope(q, cos[m], sin[m]).tolist()} for m in rows],
            "scores": scores,
        })
    (OUT / "rope.json").write_text(json.dumps(rope))

    # --- sampling ----------------------------------------------------------------------------------------------------
    def probs(logits: torch.Tensor, temperature: float, top_k: int | None, top_p: float | None) -> list[float]:
        lg = logits.float()[None, :] / temperature                     # sample_next: divide by the temperature
        if top_k is not None:                                          # sample_next: keep the top_k largest
            kth = torch.topk(lg, top_k).values[:, -1:]
            lg = lg.masked_fill(lg < kth, float("-inf"))
        if top_p is not None:
            lg = top_p_filter(lg, top_p)
        return lg.softmax(-1)[0].tolist()

    samp = {"cases": []}
    logits = torch.randn(50) * 2.5
    logits[7] = logits[9]  # a tie, to pin down what happens at the top-k boundary
    for t, k, p in [(1.0, None, None), (0.5, None, None), (2.0, None, None), (1.0, 5, None), (0.7, 10, None),
                    (1.0, None, 0.9), (1.0, 20, 0.5), (1.3, 3, None)]:
        samp["cases"].append({"temperature": t, "top_k": k, "top_p": p, "probs": probs(logits, t, k, p)})
    samp["logits"] = logits.tolist()
    # the tie case: k such that the boundary falls on the tie
    order = torch.argsort(logits, descending=True).tolist()
    k_tie = min(order.index(7), order.index(9)) + 1
    samp["cases"].append({"temperature": 1.0, "top_k": k_tie, "top_p": None, "probs": probs(logits, 1.0, k_tie, None)})
    (OUT / "sampling.json").write_text(json.dumps(samp))
    print("wrote", OUT / "rope.json", "and", OUT / "sampling.json")

    # --- tokenizer (byte-level BPE) ------------------------------------------------------------------------------------
    if a.tokenizer:
        from storybox.tokenizer import load_tokenizer
        tok = load_tokenizer(a.tokenizer)
        texts = [
            "Once upon a time, there was a little girl named Lily.",
            "She said, “Let’s go to the park!” and they went.",
            "Tom's dog didn't want to eat.   It was    sad.\n\nThe end.",
            "<|endoftext|>Once upon a time<|endoftext|>",
            "1234 apples, 56.7% of them red; 8:30am.",
            "Grüße aus Erlangen: Äpfel, Öl, Übermut, ß.",
            "Emoji 🐶🐱 and 中文 and العربية",
            "  leading spaces and trailing  ",
            "\t tabs\tand\r\nwindows newlines",
            "unbelievably supercalifragilisticexpialidocious",
        ]
        cases = [{"text": t, "ids": tok.encode(t).ids, "decoded": tok.decode(tok.encode(t).ids, skip_special_tokens=False)}
                 for t in texts]
        (OUT / "tokenizer.json").write_text(Path(a.tokenizer).read_text(encoding="utf-8"), encoding="utf-8")
        (OUT / "bpe.json").write_text(json.dumps({"cases": cases}, ensure_ascii=False), encoding="utf-8")
        print("wrote", OUT / "bpe.json")


if __name__ == "__main__":
    main()
