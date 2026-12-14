"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { loadSampling, type SamplingData } from "@/lib/samplingData";

type Ctx = { status: "loading" | "ready" | "missing"; data: SamplingData | null; demo: boolean; loadDemo: () => void };
const C = createContext<Ctx>({ status: "loading", data: null, demo: false, loadDemo: () => {} });

export function useSampling() {
  return useContext(C);
}

export function SamplingDataProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Omit<Ctx, "loadDemo">>({ status: "loading", data: null, demo: false });
  useEffect(() => {
    loadSampling("sampling").then((d) => setS(d ? { status: "ready", data: d, demo: false } : { status: "missing", data: null, demo: false }));
  }, []);
  const loadDemo = useCallback(() => {
    loadSampling("sampling-demo").then((d) => setS(d ? { status: "ready", data: d, demo: true } : { status: "missing", data: null, demo: false }));
  }, []);
  return <C.Provider value={{ ...s, loadDemo }}>{children}</C.Provider>;
}

export function SamplingStatus() {
  const { status, data, demo, loadDemo } = useSampling();
  if (status === "loading") return <div className="not-prose my-6 h-16 animate-pulse rounded-xl bg-surface-2" />;
  if (status === "missing")
    return (
      <div className="not-prose my-6 rounded-xl border border-line bg-surface px-5 py-4">
        <div className="font-semibold text-ink">The model’s distributions are not here yet</div>
        <p className="mt-1 text-[15px] text-ink-2">
          Export them from a trained StoryBox model with <code className="font-mono text-[0.9em]">tools/export_logits.py</code> (step 7 of{" "}
          <code className="font-mono text-[0.9em]">run_grid_colab.ipynb</code>) into <code className="font-mono text-[0.9em]">public/data/sampling/</code>.
        </p>
        <button onClick={loadDemo} className="sb-focus mt-3 rounded-md border border-line px-3 py-1.5 text-[14px] text-ink hover:bg-surface-2">
          Show a tiny CPU demo model instead (layout preview, not results)
        </button>
      </div>
    );
  const m = data!.model;
  return (
    <div
      className="not-prose my-6 rounded-xl border px-5 py-3.5 text-[14.5px]"
      style={demo ? { borderColor: "var(--warning)", background: "color-mix(in srgb, var(--warning) 10%, var(--surface))" } : { borderColor: "var(--border)", background: "var(--surface)" }}
    >
      {demo && <div className="font-semibold text-ink">⚠ Demo model: tiny, trained on CPU for a few minutes. Layout preview only, not results.</div>}
      <div className="text-ink-2">
        <span className="text-ink-3">Model:</span> <span className="text-ink">{m.name}</span> · {(m.params / 1e6).toFixed(1)}M parameters · d_model {m.d_model} · {m.n_layers} layers
        {m.tokens ? ` · trained on ${Math.round(m.tokens / 1e6)}M tokens` : ""} · vocabulary {m.vocab_size.toLocaleString("en")}
      </div>
    </div>
  );
}
