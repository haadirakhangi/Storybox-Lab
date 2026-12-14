"""Collect the runs of run_grid.py into compact JSON files for the page /runs of StoryBox Lab.

    python collect_runs.py --runs <folder of run_grid.py> --out ../public/data/runs --hardware "Colab T4"

Writes one <name>.json per run and an index.json. Every file is checked: the final validation record must equal
result.json, and tokens must increase monotonically. A run that is not finished (and has not diverged) is left out.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

CONFIG_KEYS = ["lr", "total_tokens", "batch_tokens", "micro_batch", "amp", "seed", "grad_clip", "warmup_steps",
               "warmup_frac", "min_lr_ratio", "weight_decay", "train_bin"]
MAX_POINTS = 600


def thin(rows: list[dict]) -> list[dict]:
    """At most MAX_POINTS rows; keeps the first and last row, and keeps every grad-norm spike of a removed stretch by
    taking the row with the largest grad_norm of each stretch."""
    if len(rows) <= MAX_POINTS:
        return rows
    stride = math.ceil(len(rows) / MAX_POINTS)
    out = []
    for i in range(0, len(rows), stride):
        chunk = rows[i:i + stride]
        out.append(max(chunk, key=lambda r: r.get("grad_norm", 0.0)))
    if out[-1] is not rows[-1]:
        out.append(rows[-1])
    return out


def collect(run: Path, hardware: str) -> dict | None:
    meta_path = run / "lab_meta.json"
    if not meta_path.exists():
        return None
    meta = json.loads(meta_path.read_text())
    finished = (run / "result.json").exists()
    diverged = json.loads((run / "diverged.json").read_text()) if (run / "diverged.json").exists() else None
    if not finished and not diverged:
        print(f"[skip] {run.name}: not finished")
        return None
    cfg = json.loads((run / "config.json").read_text())
    records = [json.loads(line) for line in (run / "log.jsonl").read_text().splitlines() if line.strip()]
    train = [r for r in records if "loss" in r]
    val = [r for r in records if "val_bpb" in r]

    # wall-clock time: every train record covers (tokens - previous tokens) at tokens_per_s
    wall, prev_tokens = 0.0, 0
    for r in train:
        if r.get("tokens_per_s"):
            wall += (r["tokens"] - prev_tokens) / r["tokens_per_s"]
        r["wall_s"] = wall
        prev_tokens = r["tokens"]

    def wall_at(tokens: int) -> float:
        best = 0.0
        for r in train:
            if r["tokens"] <= tokens:
                best = r["wall_s"]
        return best

    for name, rows in (("train", train), ("val", val)):
        toks = [r["tokens"] for r in rows]
        assert all(a < b for a, b in zip(toks, toks[1:])), f"{run.name}: {name} tokens are not increasing"

    result = json.loads((run / "result.json").read_text()) if finished else None
    if result is not None:
        assert val, f"{run.name}: no validation record"
        assert abs(val[-1]["val_bpb"] - result["val_bpb"]) < 1e-9, f"{run.name}: last val record != result.json"

    samples = []
    if (run / "samples.txt").exists():
        samples = [s.strip() for s in (run / "samples.txt").read_text(encoding="utf-8").split("\n\n---\n\n")]

    tps = sorted(r["tokens_per_s"] for r in train[len(train) // 5:] if r.get("tokens_per_s"))  # skip warm-up/compile
    train = thin(train)
    return {
        **meta,
        "hardware": hardware,
        "config": {k: cfg.get(k) for k in CONFIG_KEYS} | {"d_model": cfg["model"]["d_model"],
                                                         "n_layers": cfg["model"]["n_layers"]},
        "params": result["params"] if result else None,
        "final_bpb": result["val_bpb"] if result else None,
        "diverged": diverged,
        "median_tokens_per_s": tps[len(tps) // 2] if tps else None,
        "peak_mem_gb": max((r.get("mem_gb", 0.0) for r in train), default=0.0),
        "wall_s": train[-1]["wall_s"] if train else 0.0,
        "train": {k: [r.get(k) for r in train] for k in ("step", "tokens", "loss", "lr", "grad_norm", "wall_s")},
        "val": {"step": [r["step"] for r in val], "tokens": [r["tokens"] for r in val],
                "bpb": [r["val_bpb"] for r in val], "wall_s": [wall_at(r["tokens"]) for r in val]},
        "samples": samples,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--hardware", default="Colab T4")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    index = []
    for run in sorted(p for p in a.runs.iterdir() if p.is_dir() and not p.name.startswith("_")):
        data = collect(run, a.hardware)
        if data is None:
            continue
        (a.out / f"{run.name}.json").write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False),
                                               encoding="utf-8")
        index.append({k: data[k] for k in ("name", "group", "label", "final_bpb", "diverged")})
        print(f"[ok] {run.name}: final bpb {data['final_bpb']}, {len(data['train']['step'])} train points")
    (a.out / "index.json").write_text(json.dumps(index, indent=1), encoding="utf-8")
    print(f"{len(index)} runs -> {a.out}")


if __name__ == "__main__":
    main()
