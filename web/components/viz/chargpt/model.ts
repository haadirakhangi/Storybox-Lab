"use client";

import { useEffect, useRef, useState } from "react";
import type { CharGPTMeta } from "@/lib/math/chargpt";

/**
 * The trained character GPT, shared by all widgets of the page: one Web Worker, loaded once (9.7 MB of float16
 * weights from public/data/chargpt/, written by tools/export_char_gpt.py).
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const MAX_CHARS = 160;

export type Analysis = { text: string; att: Float32Array[]; bits: number[]; off: string[] };
type Status = "loading" | "ready" | "error";

let worker: Worker | null = null;
let status: Status = "loading";
let meta: CharGPTMeta | null = null;
let error = "";
let nextId = 1;
const waiting = new Map<number, (r: { att: Float32Array[]; bits: number[] }) => void>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((f) => f());

function start() {
  if (worker || typeof window === "undefined") return;
  worker = new Worker(new URL("../../../lib/chargpt.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.type === "ready") status = "ready";
    else if (m.type === "error") {
      status = "error";
      error = m.message;
    } else if (m.type === "result") {
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
      return;
    }
    notify();
  };
  const abs = (p: string) => new URL(`${BASE}${p}`, window.location.href).href;
  worker.postMessage({ type: "load", meta: abs("/data/chargpt/meta.json"), weights: abs("/data/chargpt/weights.bin") });
  fetch(`${BASE}/data/chargpt/meta.json`)
    .then((r) => r.json())
    .then((m: CharGPTMeta) => {
      meta = m;
      notify();
    })
    .catch(() => undefined);
}

/** The model's state: loading / ready / error, and its meta data (vocabulary, head statistics, ablations, log). */
export function useCharGPT(): { status: Status; meta: CharGPTMeta | null; error: string } {
  const [, force] = useState(0);
  useEffect(() => {
    start();
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  return { status, meta, error };
}

/** Characters the model knows (the rest is dropped), at most MAX_CHARS. */
export function clean(text: string, m: CharGPTMeta | null): string {
  if (!m) return text.slice(0, MAX_CHARS);
  return [...text]
    .filter((c) => m.chars.includes(c))
    .join("")
    .slice(0, MAX_CHARS);
}

function run(text: string, off: string[]): Promise<{ att: Float32Array[]; bits: number[] }> {
  return new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    worker!.postMessage({ type: "run", id, text, off });
  });
}

/** The attention weights and bits per character of a text, recomputed (debounced) when the text or `off` changes. */
export function useAnalysis(text: string, off: string[] = []): { a: Analysis | null; busy: boolean } {
  const { status } = useCharGPT();
  const [a, setA] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const key = off.join(",");
  useEffect(() => {
    if (status !== "ready" || text.length < 2) return;
    const my = ++latest.current;
    const timer = window.setTimeout(() => {
      setBusy(true);
      const o = key ? key.split(",") : [];
      run(text, o).then((r) => {
        if (my !== latest.current) return;
        setA({ text, att: r.att, bits: r.bits, off: o });
        setBusy(false);
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text, key, status]);
  return { a, busy };
}

/** The weights with which position t of the analysed text looks at every earlier position, for one head. */
export function row(a: Analysis, layer: number, head: number, t: number): Float32Array {
  const T = a.text.length;
  return a.att[layer].subarray(head * T * T + t * T, head * T * T + t * T + t + 1);
}

/** A short status line while the model loads. */
export function loadingText(s: Status, err: string) {
  if (s === "loading") return "Loading the trained model (9.7 MB, once per visit) …";
  if (s === "error") return `The model could not be loaded: ${err}`;
  return "";
}
