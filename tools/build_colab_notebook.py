"""Build run_grid_colab.ipynb: a self-contained Colab notebook that writes the tools below into the runtime
(%%writefile), so that only the storybox course folder and the data have to be on Google Drive.

    python build_colab_notebook.py        # after every change of run_grid.py / export_logits.py / collect_runs.py
"""

from pathlib import Path

import nbformat as nbf

HERE = Path(__file__).parent
md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell


def writefile(name: str) -> nbf.NotebookNode:
    return code(f"%%writefile /content/lab_tools/{name}\n" + (HERE / name).read_text(encoding="utf-8"))


cells = [
    md("""# StoryBox Lab: training the runs of the "What changes if...?" page

This notebook trains 14 small StoryBox runs (the NB4 ablation model, ~10M parameters) that differ from a baseline in
**one** setting each, and exports the next-token distributions of a trained model for the sampling page.

**Before you start**
1. *Runtime → Change runtime type → GPU*.
2. On Google Drive, in one folder `storybox_lab/`:
   * `storybox/`: the course folder (it contains the package folder `storybox/` with `train.py`). It must contain
     working solutions of NB4 (`train_step`, `apply_rope`, ...), otherwise training stops with `NotImplementedError`.
   * `assignment_4_data/`: the NB4 data as downloaded (the `nb4_data_*.zip` files, or already unpacked token files).
     The zips are unpacked automatically.
   * `storybox_lab_runs/`: runs that already exist (from NB4: `baseline/`, `raw/`, with `baseline/final.pt`). The
     grid skips them.
3. Adjust the paths in cell 1 if your folders are elsewhere.

**If Colab disconnects:** run the cells up to and including section 4 again, then the grid cell. Finished runs are
skipped, interrupted runs resume from their last checkpoint (every 500 steps). Results live on Drive.

Rough cost: 7 full runs × 150M tokens, one with 75M and 4 short runs × 20M tokens (if baseline and raw exist).
The NB4 ablation runs took about 18 min each on a fast Colab GPU, so expect about 3–3.5 h there and longer on a T4.
The training output prints the remaining time of the current run."""),
    md("## 1. Settings"),
    code("""LAB = "/content/drive/MyDrive/storybox_lab"
STORYBOX_DRIVE = f"{LAB}/storybox"            # the course folder: contains the package storybox/ (with train.py)
DATA_DRIVE     = f"{LAB}/assignment_4_data"   # NB4 data: nb4_data_*.zip, or the unpacked token files
RUNS_DRIVE     = f"{LAB}/storybox_lab_runs"   # results; runs that already exist here are skipped
EXPORT_DRIVE   = f"{LAB}/storybox_lab_export" # files for the website (created)"""),
    md("## 2. Mount Drive, copy code and data to the fast local disk"),
    code("""from google.colab import drive
drive.mount("/content/drive")

import os, shutil, subprocess, pathlib
os.makedirs("/content/lab_tools", exist_ok=True)  # section 4 writes the tools here (%%writefile needs the folder)
# local copies: random reads from a memory-mapped file on Drive would be far too slow
subprocess.run(["rsync", "-a", "--delete", "--exclude", ".venv", "--exclude", "runs", "--exclude", "data",
                "--exclude", ".pytest_cache", STORYBOX_DRIVE.rstrip("/") + "/", "/content/storybox/"], check=True)
subprocess.run(["rsync", "-a", "--info=progress2", DATA_DRIVE.rstrip("/") + "/", "/content/data/"], check=True)
# the NB4 data comes as zips (nb4_data_*.zip): unpack them once
for z in sorted(pathlib.Path("/content/data").glob("*.zip")):
    marker = z.with_suffix(".unpacked")
    if not marker.exists():
        print("unpacking", z.name)
        subprocess.run(["unzip", "-q", "-o", str(z), "-d", "/content/data"], check=True)
        marker.touch()
assert pathlib.Path("/content/storybox/storybox/train.py").exists(), "STORYBOX_DRIVE does not contain storybox/train.py"
for name in ["train.bin", "raw.bin", "val.bin", "tokenizer.json"]:
    hits = sorted(pathlib.Path("/content/data").rglob(name + "*"))
    print(f"{name:15s}", [str(h.relative_to("/content/data")) for h in hits] or "NOT FOUND")"""),
    md("## 3. Packages and GPU"),
    code("""!pip -q install tokenizers ftfy xxhash
!nvidia-smi --query-gpu=name,memory.total --format=csv"""),
    md("## 4. The tools (written into the runtime)"),
    writefile("run_grid.py"),
    writefile("export_logits.py"),
    writefile("collect_runs.py"),
    writefile("export_onnx.py"),
    md("## 5. Smoke test (about 2 minutes)\nTiny versions of all 14 runs. If this fails, the full grid would fail too."),
    code("""!cd /content/lab_tools && python run_grid.py --storybox /content/storybox --data /content/data \\
    --runs /content/smoke --smoke 2>&1 | grep -E "===|\\[|Summary|^  |Error" """),
    md("""## 6. The sampling page: export a trained model (a few minutes)
Uses the 10M baseline model (`storybox_lab_runs/baseline/final.pt`, the NB4 clean-data model): small enough to run
quickly in the browser. If it is not there yet, run the grid first and come back to this section."""),
    code("""import pathlib
CKPT = f"{RUNS_DRIVE}/baseline/final.pt"
assert pathlib.Path(CKPT).exists(), f"{CKPT} not found: copy the NB4 ablation_clean/final.pt there, or run the grid first"
TOKENIZER = next(str(p) for p in pathlib.Path("/content/data").rglob("tokenizer.json"))
print("using", CKPT, "and", TOKENIZER)"""),
    md("Next-token distributions (scenes 1–3 of the sampling page):"),
    code("""!cd /content/lab_tools && python export_logits.py --storybox /content/storybox --ckpt "{CKPT}" \\
    --tokenizer "{TOKENIZER}" --out {EXPORT_DRIVE}/sampling --name "StoryBox model (10M parameters, clean data)" """),
    md("The model itself for the browser (scene 4, int8 weights). The output prints how closely it matches PyTorch:"),
    code("""!pip -q install onnx onnxscript onnxruntime
!cd /content/lab_tools && python export_onnx.py --storybox /content/storybox --ckpt "{CKPT}" \\
    --tokenizer "{TOKENIZER}" --out {EXPORT_DRIVE}/model --name "StoryBox model (10M parameters, clean data)" """),
    md("""## 7. The grid (hours; resumable)
Runs in priority order (baseline, raw, seed1, half_tokens, then the optimisation and systems runs). If
`compile=true` fails on your GPU, add `--no-compile`. To train only some runs: `--only baseline raw`."""),
    code("""!cd /content/lab_tools && python run_grid.py --storybox /content/storybox --data /content/data --runs {RUNS_DRIVE}"""),
    code("""!cd /content/lab_tools && python run_grid.py --storybox /content/storybox --data /content/data --runs {RUNS_DRIVE} --list"""),
    md("## 8. Collect everything for the website"),
    code("""gpu = subprocess.run(["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"], capture_output=True,
                     text=True).stdout.strip().replace("NVIDIA ", "")
!cd /content/lab_tools && python collect_runs.py --runs {RUNS_DRIVE} --out {EXPORT_DRIVE}/runs --hardware "Colab {gpu}"
shutil.make_archive(f"{LAB}/storybox_lab_data", "zip", EXPORT_DRIVE)
print("Download storybox_lab/storybox_lab_data.zip from your Drive and unpack it into storybox-lab/web/public/data/")
print("(it contains runs/, sampling/ and model/; the collect step can be repeated whenever more runs have finished)")"""),
]

nb = nbf.v4.new_notebook(cells=cells, metadata={"accelerator": "GPU", "colab": {"gpuType": "T4"},
                                                "kernelspec": {"name": "python3", "display_name": "Python 3"}})
nbf.write(nb, HERE / "run_grid_colab.ipynb")
print("wrote", HERE / "run_grid_colab.ipynb")
