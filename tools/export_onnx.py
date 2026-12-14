"""Export a trained StoryBox model to ONNX for the live model of the sampling page (runs in the browser with
onnxruntime-web).

    python export_onnx.py --storybox <course folder> --ckpt <final.pt> --tokenizer <tokenizer.json> --out <dir>

Writes <out>/model.onnx (int8 weights, dynamic quantisation; --fp32 keeps float32), tokenizer.json and meta.json.
The graph maps input_ids (1, T) to the logits of the LAST position (1, V): the browser recomputes the prefix at
every step (no KV cache), which is simple and fast enough for a step-by-step demo.

Verification (printed): the largest logit difference between PyTorch and ONNX Runtime, and whether a 40-token
greedy continuation is identical, for three prompts.
Needs: onnx, onnxscript, onnxruntime (pip install, or --extra-path to a folder where they are installed).
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

PROMPTS = ["Once upon a time", "Lily and her mom went to the", "Tom was very sad because"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--storybox", type=Path, required=True)
    ap.add_argument("--ckpt", type=Path, required=True)
    ap.add_argument("--tokenizer", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--name", default="")
    ap.add_argument("--fp32", action="store_true", help="keep float32 weights (4x larger)")
    ap.add_argument("--extra-path", type=Path, help="a folder with onnx/onnxruntime, appended to sys.path")
    a = ap.parse_args()
    sys.path.insert(0, str(a.storybox))
    if a.extra_path:
        sys.path.append(str(a.extra_path))

    import numpy as np
    import onnxruntime as ort
    import torch
    from storybox.tokenizer import load_tokenizer
    from storybox.train import load_model

    model = load_model(a.ckpt, "cpu").eval()
    tok = load_tokenizer(a.tokenizer)
    eot = tok.token_to_id("<|endoftext|>")

    class LastLogits(torch.nn.Module):
        def __init__(self, m):
            super().__init__()
            self.m = m

        def forward(self, input_ids):
            logits, _ = self.m(input_ids)
            return logits[:, -1, :]

    wrapped = LastLogits(model).eval()
    a.out.mkdir(parents=True, exist_ok=True)
    fp32_path = a.out / ("model.onnx" if a.fp32 else "model_fp32.onnx")
    example = torch.tensor([[eot] + tok.encode("Once upon a time").ids])
    T = torch.export.Dim("T", min=1, max=model.cfg.context_length)
    torch.onnx.export(wrapped, (example,), str(fp32_path), input_names=["input_ids"], output_names=["logits"],
                      dynamic_shapes={"input_ids": {1: T}}, dynamo=True, external_data=False)
    path = fp32_path
    if not a.fp32:
        from onnxruntime.quantization import QuantType, quantize_dynamic
        path = a.out / "model.onnx"
        quantize_dynamic(str(fp32_path), str(path), weight_type=QuantType.QInt8, per_channel=True)
        fp32_path.unlink()

    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])

    @torch.no_grad()
    def torch_last(ids):
        return wrapped(torch.tensor([ids])).numpy()[0]

    def ort_last(ids):
        return sess.run(None, {"input_ids": np.array([ids], dtype=np.int64)})[0][0]

    report = []
    for p in PROMPTS:
        ids = [eot] + tok.encode(p).ids
        diff = float(np.abs(torch_last(ids) - ort_last(ids)).max())
        a_ids, b_ids = list(ids), list(ids)
        for _ in range(40):
            a_ids.append(int(torch_last(a_ids).argmax()))
            b_ids.append(int(ort_last(b_ids).argmax()))
        same = sum(x == y for x, y in zip(a_ids[len(ids):], b_ids[len(ids):]))
        report.append({"prompt": p, "max_logit_diff": diff, "greedy_tokens_identical": f"{same}/40",
                       "torch": tok.decode(a_ids[len(ids):]), "onnx": tok.decode(b_ids[len(ids):])})
        print(f"{p!r}: max |logit diff| {diff:.4f}; greedy tokens identical {same}/40")

    shutil.copy(a.tokenizer, a.out / "tokenizer.json")
    ckpt = torch.load(a.ckpt, map_location="cpu", weights_only=False)
    meta = {"name": a.name or a.ckpt.parent.name, "params": model.num_params(), "d_model": model.cfg.d_model,
            "n_layers": model.cfg.n_layers, "context_length": model.cfg.context_length,
            "vocab_size": model.cfg.vocab_size, "eot_id": eot, "tokens": ckpt.get("tokens"),
            "weights": "float32" if a.fp32 else "int8 (dynamic quantisation, per channel)",
            "bytes": path.stat().st_size, "verification": report}
    (a.out / "meta.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {path} ({path.stat().st_size / 1e6:.1f} MB), tokenizer.json, meta.json")


if __name__ == "__main__":
    main()
