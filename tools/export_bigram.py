"""Data and golden fixtures for the Notebook 1 pages (the bigram model and gradient descent).

    python export_bigram.py --storybox ../../storybox_start/storybox

Writes
  web/public/data/bigram/bigram.json  the corpus as the pages need it: the vocabulary, the V x V pair counts of the
                                      training text (stories_small.jsonl) and of the validation text, the word
                                      frequencies (rank-frequency curve) and a word list for "is this a real word"
  web/fixtures/bigram.json            reference numbers from PyTorch for the golden tests of lib/math/bigram.ts

The text is built exactly as in Notebook 1 (stories joined with the separator "|"; validation stories with
characters outside the vocabulary dropped), and words are split as in Section 1.2 (lower-case, punctuation stripped
at both ends).
"""

from __future__ import annotations

import argparse
import json
import math
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "web"
OUT_DATA = ROOT / "public" / "data" / "bigram" / "bigram.json"
OUT_FIX = ROOT / "fixtures" / "bigram.json"
END = "|"
PUNCT = ".,!?;:\"'()"


def load(path: Path) -> list[str]:
    with open(path, encoding="utf-8") as f:
        return [json.loads(line)["text"] for line in f]


def words_of(text: str) -> list[str]:
    out = []
    for tok in text.split():
        w = tok.lower().strip(PUNCT)
        if w:
            out.append(w)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True)
    a = ap.parse_args()
    import torch
    import torch.nn.functional as F

    data_dir = a.storybox / "data" / "char"
    stories = load(data_dir / "stories_small.jsonl")
    text = "".join(s + END for s in stories)
    chars = sorted(set(text))
    V = len(chars)
    stoi = {c: i for i, c in enumerate(chars)}
    val_stories = load(data_dir / "val.jsonl")
    val_text = "".join(s + END for s in val_stories if set(s) <= set(chars))

    ids = torch.tensor([stoi[c] for c in text], dtype=torch.long)
    vids = torch.tensor([stoi[c] for c in val_text], dtype=torch.long)
    N = torch.bincount(ids[:-1] * V + ids[1:], minlength=V * V).reshape(V, V)
    M = torch.bincount(vids[:-1] * V + vids[1:], minlength=V * V).reshape(V, V)
    uni = torch.bincount(ids, minlength=V)

    # the pair counts of shorter training texts (the first n characters), sparse: [index a*V+b, count, ...]
    prefixes = {}
    for n in (2_000, 20_000, 200_000):
        x = ids[:n]
        Np = torch.bincount(x[:-1] * V + x[1:], minlength=V * V)
        nz = torch.nonzero(Np).flatten()
        prefixes[str(n)] = {"stories": text[:n].count(END), "pairs": torch.stack([nz, Np[nz]], 1).flatten().tolist()}

    # ---- reference numbers (the notebook's formulas, in float64) ----
    def bpc_matrix(alpha: float) -> float:
        P = (N.double() + alpha) / (N.double() + alpha).sum(1, keepdim=True)
        return (-torch.log2(P[vids[:-1], vids[1:]])).mean().item()

    bpc = {str(al): bpc_matrix(al) for al in (0.01, 0.1, 1.0, 10.0, 100.0)}
    x = ids[:2_000]
    N2 = torch.bincount(x[:-1] * V + x[1:], minlength=V * V).reshape(V, V).double()
    bpc_2000 = {}
    for al in (0.001, 0.1, 10.0):
        P2 = (N2 + al) / (N2 + al).sum(1, keepdim=True)
        bpc_2000[str(al)] = [(-(N2 * torch.log2(P2)).sum() / N2.sum()).item(), (-torch.log2(P2[vids[:-1], vids[1:]])).mean().item()]
    bpc_train = (-torch.log2(((N.double() + 1) / (N.double() + 1).sum(1, keepdim=True))[ids[:-1], ids[1:]])).mean().item()
    pu = (uni.double() + 1) / (len(text) + V)
    bpc_unigram = (-torch.log2(pu[vids[1:]])).mean().item()
    unseen = int(((N == 0) & (M > 0)).sum())
    unseen_occ = int(M[(N == 0)].sum())

    # words: rank-frequency, coverage, distinct words
    wc = Counter()
    for s in stories:
        wc.update(words_of(s))
    freqs = sorted(wc.values(), reverse=True)
    total = sum(freqs)
    cov = {str(k): sum(freqs[:k]) / total for k in (10, 100, 1000)}
    rle: list[list[int]] = []
    for f in freqs:
        if rle and rle[-1][0] == f:
            rle[-1][1] += 1
        else:
            rle.append([f, 1])
    top = wc.most_common(60)

    # ---- gradient descent on f(w) = (w - 3)^2 + 1 with autograd (Section 5.2) ----
    def gd(lr: float, steps: int = 30, w_init: float = -2.0) -> list[float]:
        w = torch.tensor(w_init, dtype=torch.float64, requires_grad=True)
        traj = [w.item()]
        for _ in range(steps):
            f = (w - 3) ** 2 + 1
            f.backward()
            with torch.no_grad():
                w -= lr * w.grad
            w.grad.zero_()
            traj.append(w.item())
        return traj

    # ---- softmax / cross-entropy on a few logits ----
    logits = torch.tensor([[2.0, 1.0, 0.1, -1.0, 3.0], [100.0, 0.0, 50.0, -20.0, 99.0]], dtype=torch.float64)
    targets = torch.tensor([4, 2])
    ce = F.cross_entropy(logits, targets, reduction="none").tolist()

    # ---- the neural bigram with full-batch Adam on the counts (the expected mini-batch gradient) ----
    W = torch.zeros(V, V, dtype=torch.float64, requires_grad=True)
    opt = torch.optim.Adam([W], lr=0.1)
    Nd = N.double()
    adam_loss = []
    for _ in range(40):
        loss = -(Nd * torch.log_softmax(W, dim=1)).sum() / Nd.sum()
        opt.zero_grad()
        loss.backward()
        opt.step()
        adam_loss.append(loss.item() / math.log(2))
    q = stoi["q"]
    W_q = W.detach()[q].tolist()
    val_after = (-(M.double() * torch.log_softmax(W.detach(), 1)).sum() / M.sum()).item() / math.log(2)

    data = {
        "chars": "".join(chars),
        "V": V,
        "N": N.flatten().tolist(),
        "M": M.flatten().tolist(),
        "unigram": uni.tolist(),
        "train_chars": len(text),
        "val_chars": len(val_text),
        "n_stories": len(stories),
        "prefixes": prefixes,
        "words": {
            "total": total,
            "distinct": len(freqs),
            "once": sum(1 for f in freqs if f == 1),
            "rle": rle,
            "top": [[w, n] for w, n in top],
            "vocab": sorted(wc),
        },
        "ref": {"bpc_bigram": bpc["1.0"], "bpc_unigram": bpc_unigram, "bpc_train": bpc_train,
                "unseen_pairs": unseen, "unseen_occurrences": unseen_occ},
    }
    OUT_DATA.parent.mkdir(parents=True, exist_ok=True)
    OUT_DATA.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")

    fix = {
        "V": V,
        "chars": "".join(chars),
        "bpc": bpc,
        "bpc_train": bpc_train,
        "bpc_unigram": bpc_unigram,
        "unseen": unseen,
        "unseen_occ": unseen_occ,
        "bpc_2000": bpc_2000,
        "coverage": cov,
        "distinct": len(freqs),
        "once": data["words"]["once"],
        "gd": {str(lr): gd(lr) for lr in (0.01, 0.1, 0.5, 0.9, 1.1)},
        "softmax": {"logits": logits.tolist(), "targets": targets.tolist(), "ce": ce,
                    "probs": torch.softmax(logits, 1).tolist()},
        "adam": {"loss": adam_loss, "W_q": W_q, "val": val_after},
    }
    OUT_FIX.write_text(json.dumps(fix, indent=1), encoding="utf-8")
    print(f"V = {V}; train {len(text):,} chars, val {len(val_text):,}")
    print(f"bpc uniform {math.log2(V):.3f} unigram {bpc_unigram:.3f} bigram {bpc['1.0']:.4f} (train {bpc_train:.4f})")
    print("bpc by alpha:", {k: round(v, 4) for k, v in bpc.items()})
    print(f"unseen pairs: {unseen} kinds, {unseen_occ} occurrences in val")
    print(f"words: {total:,} tokens, {len(freqs):,} distinct, {data['words']['once']:,} once; coverage {cov}")
    print(f"adam 40 steps: {adam_loss[0]:.3f} -> {adam_loss[-1]:.3f}; val {val_after:.3f}")
    print(f"data file: {OUT_DATA.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
