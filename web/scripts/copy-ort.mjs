// Copy the WebAssembly runtime of onnxruntime-web to public/ort/, where the live model loads it from (only when a
// visitor clicks "Load model"). Runs before `dev` and `build`.
import { copyFile, mkdir } from "node:fs/promises";

const SRC = "node_modules/onnxruntime-web/dist";
const FILES = ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"];
await mkdir("public/ort", { recursive: true });
for (const f of FILES) await copyFile(`${SRC}/${f}`, `public/ort/${f}`);
console.log(`copy-ort: ${FILES.length} files -> public/ort/`);
