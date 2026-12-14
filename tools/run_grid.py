"""Train the runs of the "What changes if...?" explorer (StoryBox Lab, page /runs).

Every run is the NB4 ablation model (d_model=320, n_layers=6, about 10M parameters) with ONE setting changed against
the baseline. The runs call the unchanged training script of the course (``python -m storybox.train``), so the
curves come from exactly the code that the students write and run.

Usage (Colab or any GPU machine; see run_grid_colab.ipynb):

    python run_grid.py --storybox /content/storybox --data /content/data --runs /content/drive/MyDrive/storybox_lab_runs
    python run_grid.py ... --only baseline raw     # a subset
    python run_grid.py ... --list                  # show the grid and the state of every run

The script is safe to repeat: a finished run is skipped, an interrupted run resumes from its last checkpoint
(``save_every``), and a run whose loss became NaN/inf is recorded as diverged (diverged.json) instead of
stopping the grid.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path

# ---------------------------------------------------------------------------------------------------------------------
# The grid. Order = priority: if Colab time runs out, the most instructive runs exist first.
# ---------------------------------------------------------------------------------------------------------------------

FULL = 1.5e8      # tokens of a full run (as the NB4 ablation)
SHORT = 2.0e7     # tokens of a systems run: the curves only need to show "same per token"
BASE = ["d_model=320", "n_layers=6", "lr=3e-3", "save_every=500", "skip_if_done=true"]

# eval_every: about 30 evaluations per run, so that the validation curves are smooth
STEPS_FULL = round(FULL / 32768)
STEPS_SHORT = round(SHORT / 32768)

GRID: list[dict] = [
    # --- data ----------------------------------------------------------------------------------------------------
    dict(name="baseline", group="baseline", label="Baseline (clean data)", data="clean", tokens=FULL, args=[]),
    dict(name="raw", group="data", label="Raw crawl instead of the clean corpus", data="raw", tokens=FULL, args=[]),
    # --- noise -----------------------------------------------------------------------------------------------------
    dict(name="seed1", group="noise", label="Baseline, other random seed", data="clean", tokens=FULL,
         args=["seed=1"]),
    dict(name="half_tokens", group="data", label="Clean data, half the tokens (75M)", data="clean", tokens=FULL / 2,
         args=[]),
    # --- optimisation ----------------------------------------------------------------------------------------------
    dict(name="lr_low", group="optim", label="Learning rate x1/3 (1e-3)", data="clean", tokens=FULL,
         args=["lr=1e-3"]),
    dict(name="lr_high", group="optim", label="Learning rate x3.3 (1e-2)", data="clean", tokens=FULL,
         args=["lr=1e-2"]),
    dict(name="lr_xhigh", group="optim", label="Learning rate x10 (3e-2)", data="clean", tokens=FULL,
         args=["lr=3e-2"]),
    dict(name="no_warmup", group="optim", label="No warmup", data="clean", tokens=FULL,
         args=["warmup_steps=0", "warmup_frac=0"]),
    dict(name="no_clip", group="optim", label="No gradient clipping", data="clean", tokens=FULL,
         args=["grad_clip=1e9"]),
    dict(name="const_lr", group="optim", label="Constant learning rate (no cosine decay)", data="clean", tokens=FULL,
         args=["min_lr_ratio=1.0"]),
    # --- systems: short runs, compared with their own short baseline -----------------------------------------------
    dict(name="sys_base", group="systems", label="Systems baseline (fp16, micro-batch 16, 20M tokens)",
         data="clean", tokens=SHORT, args=[]),
    dict(name="sys_fp32", group="systems", label="fp32 instead of fp16 autocast", data="clean", tokens=SHORT,
         args=["amp=false"]),
    dict(name="sys_mb4", group="systems", label="Micro-batch 4 (16 accumulation steps)", data="clean",
         tokens=SHORT, args=["micro_batch=4"]),
    dict(name="sys_mb64", group="systems", label="Micro-batch 64 (no accumulation)", data="clean", tokens=SHORT,
         args=["micro_batch=64"]),
]


def find_data(data: Path) -> dict[str, Path]:
    """Locate train.bin, raw.bin (or its parts), val.bin and tokenizer.json in data/, data/tokens/ or, failing that,
    anywhere below data/ (the unpacked NB4 zips put them in storybox/data/tokens/)."""
    out = {}
    for key, name in [("clean", "train.bin"), ("raw", "raw.bin"), ("val", "val.bin"), ("tok", "tokenizer.json")]:
        folders = [data / "tokens", data] + sorted({p.parent for p in data.rglob(name + "*")})
        for folder in folders:
            p = folder / name
            if p.exists() or any(folder.glob(name + ".part*")):
                out[key] = p
                break
        else:
            raise FileNotFoundError(f"{name} not found anywhere in {data}")
    return out


# The course code mixes two import styles: ``from storybox.data import ...`` (the package folder on the path) and, in
# train(), ``from storybox.storybox.generate import ...`` (the folder above it on the path). This launcher makes both
# names point to the same package, so the course code runs unchanged whichever style it uses.
LAUNCH = ("import runpy, sys, storybox; sys.modules.setdefault('storybox.storybox', storybox); "
          "runpy.run_module('storybox.train', run_name='__main__', alter_sys=True)")


def state(run: Path) -> str:
    if (run / "result.json").exists():
        return "finished"
    if (run / "diverged.json").exists():
        return "diverged"
    if (run / "ckpt.pt").exists():
        return "interrupted (resumes)"
    if (run / "config.json").exists():
        return "started"
    return "not started"


def command(spec: dict, paths: dict[str, Path], out: Path, compile_: bool, smoke: bool = False,
            tiny: bool = False) -> list[str]:
    steps = round(spec["tokens"] / 32768)
    args = list(BASE) + [
        f"out_dir={out}",
        f"train_bin={paths[spec['data']]}",
        f"val_bin={paths['val']}",
        f"tokenizer={paths['tok']}",
        f"total_tokens={spec['tokens']:.0f}",
        f"eval_every={max(1, steps // 30)}",
        # a shorter evaluation for the short runs, so that evaluation does not dominate their wall-clock time
        f"eval_tokens={250_000 if spec['tokens'] < FULL / 2 else 1_000_000}",
        f"compile={'true' if compile_ else 'false'}",
    ]
    if smoke:  # a tiny version of every run: checks the whole pipeline in a minute (even on a CPU)
        args += ["d_model=64", "n_layers=2", "context_length=128", "batch_tokens=4096", "total_tokens=40960",
                 "eval_every=2", "eval_tokens=16384", "final_eval_tokens=16384", "warmup_steps=2"]
    if tiny:  # a CPU-sized version with real curves (1/100 of the tokens): for developing the website only
        tiny_tokens = spec["tokens"] / 100
        tiny_steps = max(1, round(tiny_tokens / 8192))
        args += ["d_model=128", "n_layers=2", "context_length=128", "batch_tokens=8192", f"total_tokens={tiny_tokens:.0f}",
                 f"eval_every={max(1, tiny_steps // 30)}", "eval_tokens=32768", "final_eval_tokens=65536",
                 "warmup_steps=5", "log_every=2"]
    args += spec["args"]  # the one setting that the run changes (later options win)
    if smoke and "micro_batch=64" in spec["args"]:
        args.append("micro_batch=32")  # one micro-batch = the whole (smaller) smoke batch
    return [sys.executable, "-c", LAUNCH] + args


def run_one(spec: dict, paths: dict[str, Path], runs: Path, storybox: Path, compile_: bool,
            smoke: bool = False, tiny: bool = False) -> str:
    out = runs / spec["name"]
    st = state(out)
    if st in ("finished", "diverged"):
        print(f"[skip] {spec['name']}: {st}", flush=True)
        return st
    out.mkdir(parents=True, exist_ok=True)
    (out / "lab_meta.json").write_text(json.dumps({k: spec[k] for k in ("name", "group", "label", "data")}, indent=2))
    cmd = command(spec, paths, out, compile_, smoke, tiny)
    print(f"\n=== {spec['name']}: {spec['label']} ===\n{' '.join(cmd[3:])}", flush=True)
    t0 = time.time()
    tail: list[str] = []
    with open(out / "stdout.txt", "a", encoding="utf-8") as logf:
        proc = subprocess.Popen(cmd, cwd=storybox, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                env={**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8",
                                     "PYTHONUTF8": "1"},
                                encoding="utf-8", errors="replace")
        assert proc.stdout is not None
        for line in proc.stdout:
            print(line, end="", flush=True)
            logf.write(line)
            tail = (tail + [line])[-40:]
        proc.wait()
    text = "".join(tail)
    if proc.returncode == 0:
        print(f"[done] {spec['name']} in {(time.time() - t0) / 60:.1f} min", flush=True)
        return "finished"
    if "FloatingPointError" in text:
        # the loss became NaN/inf: a result in its own right (lr x10). Keep the log, record where it happened.
        last_step = 0
        log = out / "log.jsonl"
        if log.exists():
            for line in log.read_text().splitlines():
                if line.strip():
                    last_step = max(last_step, json.loads(line).get("step", 0))
        (out / "diverged.json").write_text(json.dumps({"diverged": True, "last_logged_step": last_step,
                                                       "message": tail[-1].strip() if tail else ""}, indent=2))
        ckpt = out / "ckpt.pt"
        if ckpt.exists():
            ckpt.unlink()  # a rerun must not resume a diverged run
        print(f"[diverged] {spec['name']} after step {last_step}", flush=True)
        return "diverged"
    print(f"[FAILED] {spec['name']} (exit code {proc.returncode}); see {out / 'stdout.txt'}", flush=True)
    return "failed"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--storybox", type=Path, required=True, help="the course folder that contains storybox/")
    ap.add_argument("--data", type=Path, required=True, help="folder with train.bin, raw.bin, val.bin, tokenizer.json")
    ap.add_argument("--runs", type=Path, required=True, help="output folder (put it on Google Drive in Colab)")
    ap.add_argument("--only", nargs="*", help="names of the runs to train (default: all, in priority order)")
    ap.add_argument("--list", action="store_true", help="only show the grid and the state of every run")
    ap.add_argument("--no-compile", action="store_true", help="compile=false (about 50%% slower, but always works)")
    ap.add_argument("--smoke", action="store_true", help="tiny versions of the runs in <runs>/_smoke: tests the pipeline")
    ap.add_argument("--tiny", action="store_true", help="CPU-sized runs with real curves, for developing the website")
    a = ap.parse_args()

    specs = [s for s in GRID if not a.only or s["name"] in a.only]
    unknown = set(a.only or []) - {s["name"] for s in GRID}
    if unknown:
        sys.exit(f"unknown run names: {sorted(unknown)}; choose from {[s['name'] for s in GRID]}")
    if a.smoke:
        a.runs = a.runs / "_smoke"
    a.runs.mkdir(parents=True, exist_ok=True)

    if a.list:
        for s in GRID:
            print(f"{s['name']:12s} {s['tokens'] / 1e6:5.0f}M tok  {state(a.runs / s['name']):22s} {s['label']}")
        return

    paths = find_data(a.data)
    results = {}
    for s in specs:
        results[s["name"]] = run_one(s, paths, a.runs, a.storybox, compile_=not a.no_compile, smoke=a.smoke,
                                     tiny=a.tiny)
    print("\nSummary:")
    for name, st in results.items():
        print(f"  {name:12s} {st}")


if __name__ == "__main__":
    main()
