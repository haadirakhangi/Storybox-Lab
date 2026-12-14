"""Export next-token distributions of a trained StoryBox model for the sampling page of StoryBox Lab.

Writes <out>/sampling.json with
  * model:      which checkpoint, parameters, training tokens (shown on the page)
  * vocab:      the display text of every token id
  * prompts:    for a few prompts, ALL vocab logits at the last position (temperature can then be applied exactly
                in the browser)
  * paths:      a few stories sampled at temperature 1 (no top-k): for every step the sampled token, its
                probability, the entropy, the 10 most likely tokens, and the tail mass outside the top-k for a grid
                of temperatures and k (the "errors compound" scene uses these real per-step numbers).

Usage:
    python export_logits.py --storybox /content/storybox --ckpt <final.pt> --tokenizer <tokenizer.json> --out <dir>
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

PROMPTS = [
    ("", "The start of a story"),
    ("Once upon a", "A fixed phrase"),
    ("Once upon a time, there was a little", "Many good choices"),
    ("Lily and her mom went to the", "A place"),
    ("The dog wagged its", "A near-certain word"),
    ("One day, Ben found a shiny", "An object"),
    ("Tom was very sad because", "A reason"),
    ("She was so happy that she", "An action"),
]
TEMPERATURES = [0.5, 0.7, 0.8, 1.0, 1.2, 1.5]
KS = [1, 3, 5, 10, 20, 50, 100, 200, 500]
PATH_PROMPT = "Once upon a time"
N_PATHS, PATH_LEN = 4, 150


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True, help="the course folder that contains storybox/")
    ap.add_argument("--ckpt", type=Path, required=True, help="final.pt of a finished run")
    ap.add_argument("--tokenizer", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--name", default="", help="how the page names the model (default: from the path)")
    a = ap.parse_args()

    sys.path.insert(0, str(a.storybox))
    import torch
    from storybox.tokenizer import _bytes_to_unicode, load_tokenizer
    from storybox.train import load_model

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = load_model(a.ckpt, device).eval()
    tok = load_tokenizer(a.tokenizer)
    eot = tok.token_to_id("<|endoftext|>")
    V = model.cfg.vocab_size

    # --- display text of every token: byte-level symbols -> bytes -> text ------------------------------------------
    byte_decoder = {c: b for b, c in _bytes_to_unicode().items()}
    vocab = [""] * V
    for token, idx in tok.get_vocab().items():
        if idx >= V:
            continue
        if all(c in byte_decoder for c in token):
            vocab[idx] = bytes(byte_decoder[c] for c in token).decode("utf-8", errors="replace")
        else:
            vocab[idx] = token  # special tokens such as <|endoftext|>

    @torch.no_grad()
    def last_logits(ids: list[int]) -> torch.Tensor:
        x = torch.tensor([ids], device=device)
        logits, _ = model(x)
        return logits[0, -1].float()

    # --- full distributions for the prompts -------------------------------------------------------------------------
    prompts = []
    for text, note in PROMPTS:
        ids = [eot] + (tok.encode(text).ids if text else [])
        lg = last_logits(ids)
        p = lg.softmax(-1)
        prompts.append({
            "text": text, "note": note,
            "tokens": [vocab[i] for i in ids[1:]],
            "logits": [round(float(v), 3) for v in lg.tolist()],
            "entropy_bits": float(-(p * p.clamp_min(1e-30).log2()).sum()),
        })

    # --- sampled paths: real per-step tail masses -------------------------------------------------------------------
    g = torch.Generator(device=device).manual_seed(1234)
    paths = []
    base = [eot] + tok.encode(PATH_PROMPT).ids
    for _ in range(N_PATHS):
        ids = list(base)
        steps = []
        for _ in range(PATH_LEN):
            lg = last_logits(ids[-model.cfg.context_length:])
            p1 = lg.softmax(-1)
            nxt = int(torch.multinomial(p1, 1, generator=g))
            sorted_lg = lg.sort(descending=True).values
            tail = []  # tail[t][j]: mass outside the top-KS[j] at temperature TEMPERATURES[t]
            for tau in TEMPERATURES:
                pt = (sorted_lg / tau).softmax(-1)
                cum = pt.cumsum(-1)
                tail.append([round(max(0.0, 1.0 - float(cum[k - 1])), 6) for k in KS])
            top = p1.topk(10)
            steps.append({
                "id": nxt, "p": round(float(p1[nxt]), 6),
                "rank": int((p1 > p1[nxt]).sum()) + 1,
                "entropy_bits": round(float(-(p1 * p1.clamp_min(1e-30).log2()).sum()), 4),
                "top": [[int(i), round(float(v), 5)] for v, i in zip(top.values.tolist(), top.indices.tolist())],
                "tail": tail,
            })
            ids.append(nxt)
            if nxt == eot:
                break
        paths.append({"prompt": PATH_PROMPT, "steps": steps})

    a.out.mkdir(parents=True, exist_ok=True)
    meta = {
        "name": a.name or f"{a.ckpt.parent.name} ({a.ckpt.parent.parent.name})",
        "params": model.num_params(),
        "d_model": model.cfg.d_model, "n_layers": model.cfg.n_layers, "vocab_size": V,
    }
    ckpt = torch.load(a.ckpt, map_location="cpu", weights_only=False)
    meta["tokens"] = ckpt.get("tokens")
    data = {"model": meta, "temperatures": TEMPERATURES, "ks": KS, "vocab": vocab, "prompts": prompts,
            "paths": paths}
    path = a.out / "sampling.json"
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {path} ({path.stat().st_size / 1e6:.2f} MB); model {meta['name']}, "
          f"{meta['params'] / 1e6:.1f}M parameters; entropy of the prompts: "
          + ", ".join(f"{p['entropy_bits']:.2f}" for p in prompts) + " bits")


if __name__ == "__main__":
    main()
