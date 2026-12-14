"""Everything the MinHash page (Notebook 3, Section 6) needs from the course code, on the CPU in under a minute:

    python export_dedup.py --storybox ../../storybox_start/storybox

1. web/lib/math/minhashParams.json: the 128 hash functions of dedup.MinHasher(num_perm=128, seed=0), so that the
   browser computes the same signatures as the notebook.
2. web/fixtures/dedup.json: golden values of canonical, exact_hash, hash32, shingles, MinHasher.signature,
   lsh_candidate_prob, lsh_candidates and near_duplicate_clusters, for the TypeScript tests.
3. web/public/data/dedup/pairs.json: real near-duplicate pairs of the labelled dev split (a near duplicate and the
   clean document of the story it was made from), as the notebook builds them in Section 6.3: the extracted text
   of both documents and the kind of edit. Documents with planted personal data are skipped.

The course files are only imported, never changed.
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import random
import sys
import zipfile
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent.parent / "web"

STORY = ("Once upon a time, there was a little dog named Max. Max loved to run in the park with his friend Sue. "
         "One day, they found a big red ball under a tree. They played with the ball until the sun went down. "
         "Then Max and Sue walked home, tired and happy.")
OTHER = ("Lily had a small garden behind her house. Every morning she gave water to the flowers and talked to "
         "the bees. When the first tomato turned red, she picked it and shared it with her brother.")


def read_jsonl_gz(zf: zipfile.ZipFile, name: str) -> list[dict]:
    with zf.open(name) as raw, gzip.open(io.BufferedReader(raw), "rt", encoding="utf-8") as f:
        return [json.loads(line) for line in f]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True, help="the storybox folder (with storybox/ and data/)")
    ap.add_argument("--data", type=Path, help="nb3_data_part1.zip (default: <storybox>/data/nb3_data_part1.zip)")
    ap.add_argument("--per-kind", type=int, default=30, help="pairs per kind of edit")
    a = ap.parse_args()
    sys.path.insert(0, str(a.storybox))
    from storybox import cleaning, dedup

    # --- 1. the hash functions ---------------------------------------------------------------------------------------
    mh = dedup.MinHasher(num_perm=128, seed=0)
    params = {"num_perm": 128, "seed": 0, "a": [str(int(v)) for v in mh.a], "b": [str(int(v)) for v in mh.b]}
    (WEB / "lib" / "math" / "minhashParams.json").write_text(json.dumps(params), encoding="utf-8")

    # --- 2. golden fixtures ------------------------------------------------------------------------------------------
    texts = [
        STORY,
        STORY.upper().replace(",", ""),
        STORY.replace("Max", "Rex"),
        STORY + " They slept all night long.",
        OTHER,
        'Tom said: "Hi!"\n\nThe End.',
        "tom said hi - the end",
        "Short text.",
        "Ünïcödé café — naïve “quotes” and tabs\tand\nnewlines 123",
        "",
    ]
    sigs = [mh.signature(dedup.shingles(t)) for t in texts[:5]]
    fx = {
        "canonical": [{"text": t, "canonical": dedup.canonical(t), "exact_hash": dedup.exact_hash(t)} for t in texts],
        "hash32": [{"s": s, "h": dedup.hash32(s)} for s in
                   ["once upon a time there", "", "a", "abc", "hello world", "the dog wagged its tail",
                    "x" * 15, "y" * 16, "z" * 33, "ünïcödé"]],
        "shingles": [{"text": t, "hashes": [int(h) for h in dedup.shingles(t)]} for t in texts],
        "signatures": [{"text": t, "sig": [int(v) for v in s]} for t, s in zip(texts[:5], sigs)],
        "prob": [{"s": s, "bands": b, "rows": r, "p": float(dedup.lsh_candidate_prob(s, b, r))}
                 for s in [0.0, 0.2, 0.4, 0.5, 0.8, 0.95, 1.0] for b, r in [(16, 8), (64, 2), (4, 32), (20, 5)]],
    }
    # LSH and clusters on a small set: the five signatures above plus copies and near copies
    stack = np.stack(sigs + [mh.signature(dedup.shingles(STORY.replace("park", "garden"))),
                             mh.signature(dedup.shingles(OTHER + " The end.")), sigs[0].copy()])
    fx["lsh"] = {
        "signatures": stack.astype(int).tolist(),
        "candidates": {f"{b}x{r}": sorted([list(map(int, p)) for p in dedup.lsh_candidates(stack, b, r)])
                       for b, r in [(16, 8), (32, 4), (4, 32)]},
        "clusters": {f"{b}x{r}": [int(c) for c in dedup.near_duplicate_clusters(stack, b, r, threshold=0.7, fast=False)]
                     for b, r in [(16, 8), (32, 4), (4, 32)]},
    }
    (WEB / "fixtures" / "dedup.json").write_text(json.dumps(fx, ensure_ascii=False), encoding="utf-8")

    # --- 3. real pairs of the dev split ------------------------------------------------------------------------------
    zpath = a.data or a.storybox / "data" / "nb3_data_part1.zip"
    with zipfile.ZipFile(zpath) as zf:
        docs = {r["id"]: r["text"] for r in read_jsonl_gz(zf, "storybox/data/crawl/dev/dev.jsonl.gz")}
        labels = {r["id"]: r for r in read_jsonl_gz(zf, "storybox/data/crawl/dev/dev_labels.jsonl.gz")}

    def extract(text: str) -> str:  # Section 2.2 of the notebook
        if cleaning.looks_like_html(text):
            text = cleaning.html_to_text(text)
        text = cleaning.normalize_text(text)
        return cleaning.remove_boilerplate(text)

    doc_of_story = {r["story"]: i for i, r in labels.items() if r["category"] == "clean" and not r.get("pii")}
    by_kind: dict[str, list[tuple[str, str]]] = {}
    for i, r in labels.items():
        if r["category"] != "near_dup" or r.get("pii"):
            continue
        original = doc_of_story.get(r["cluster"])
        if original is not None:
            by_kind.setdefault(r["subtype"], []).append((i, original))

    rng = random.Random(0)
    out_docs: list[str] = []
    index: dict[str, int] = {}

    def doc(i: str) -> int:
        if i not in index:
            index[i] = len(out_docs)
            out_docs.append(extract(docs[i]))
        return index[i]

    pairs = []
    for kind in sorted(by_kind):
        chosen = rng.sample(by_kind[kind], min(a.per_kind, len(by_kind[kind])))
        for near, original in chosen:
            pairs.append({"kind": kind, "a": doc(original), "b": doc(near)})
    rng.shuffle(pairs)

    # the true Jaccard similarity of every pair (for the check on the page)
    for p in pairs:
        sa, sb = dedup.shingles(out_docs[p["a"]]), dedup.shingles(out_docs[p["b"]])
        p["j"] = round(len(np.intersect1d(sa, sb)) / len(np.union1d(sa, sb)), 4)

    out = WEB / "public" / "data" / "dedup"
    out.mkdir(parents=True, exist_ok=True)
    meta = {"source": "Notebook 3 dev split (50,000 labelled documents)", "pairs": len(pairs),
            "kinds": {k: sum(p["kind"] == k for p in pairs) for k in sorted(by_kind)},
            "available": {k: len(v) for k, v in sorted(by_kind.items())}}
    (out / "pairs.json").write_text(json.dumps({"meta": meta, "docs": out_docs, "pairs": pairs}, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(meta, indent=1))
    print(f"wrote {out / 'pairs.json'} ({(out / 'pairs.json').stat().st_size / 1e3:.0f} kB), fixtures and parameters")


if __name__ == "__main__":
    main()
