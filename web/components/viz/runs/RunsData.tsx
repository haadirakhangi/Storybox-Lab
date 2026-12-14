"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { loadRuns, type RunData } from "@/lib/runs";

type Ctx = {
  status: "loading" | "ready" | "missing";
  runs: Record<string, RunData>;
  demo: boolean;
  loadDemo: () => void;
};

const RunsCtx = createContext<Ctx>({ status: "loading", runs: {}, demo: false, loadDemo: () => {} });

export function useRuns() {
  return useContext(RunsCtx);
}

/** Loads public/data/runs/ (the Colab grid). Without it, the page offers the tiny CPU demo runs (layout only). */
export function RunsDataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<Ctx, "loadDemo">>({ status: "loading", runs: {}, demo: false });

  useEffect(() => {
    loadRuns("runs").then((r) => setState(r ? { status: "ready", runs: r, demo: false } : { status: "missing", runs: {}, demo: false }));
  }, []);

  const loadDemo = useCallback(() => {
    setState((s) => ({ ...s, status: "loading" }));
    loadRuns("runs-demo").then((r) => setState(r ? { status: "ready", runs: r, demo: true } : { status: "missing", runs: {}, demo: false }));
  }, []);

  return <RunsCtx.Provider value={{ ...state, loadDemo }}>{children}</RunsCtx.Provider>;
}

/** Shown at the top of the page: where the data comes from, or how to produce it. */
export function RunsStatus() {
  const { status, runs, demo, loadDemo } = useRuns();
  if (status === "loading") return <div className="not-prose my-6 h-20 animate-pulse rounded-xl bg-surface-2" />;
  if (status === "missing")
    return (
      <div className="not-prose my-6 rounded-xl border border-line bg-surface px-5 py-4">
        <div className="font-semibold text-ink">The training runs are not here yet</div>
        <p className="mt-1 text-[15px] text-ink-2">
          This page shows real runs of the StoryBox training script. Train them with <code className="font-mono text-[0.9em]">tools/run_grid_colab.ipynb</code>{" "}
          and unpack the exported files into <code className="font-mono text-[0.9em]">public/data/runs/</code>.
        </p>
        <button onClick={loadDemo} className="sb-focus mt-3 rounded-md border border-line px-3 py-1.5 text-[14px] text-ink hover:bg-surface-2">
          Show tiny CPU demo runs instead (layout preview, not results)
        </button>
      </div>
    );
  const any = Object.values(runs)[0];
  const base = runs.baseline;
  return (
    <div
      className="not-prose my-6 rounded-xl border px-5 py-3.5 text-[14.5px]"
      style={demo ? { borderColor: "var(--warning)", background: "color-mix(in srgb, var(--warning) 10%, var(--surface))" } : { borderColor: "var(--border)", background: "var(--surface)" }}
    >
      {demo ? (
        <>
          <div className="font-semibold text-ink">⚠ Demo data: tiny CPU runs (layout preview only)</div>
          <div className="text-ink-2">
            A {base?.params ? `${(base.params / 1e6).toFixed(1)}M` : "tiny"}-parameter model trained on a few thousand stories, 1/100 of the real token
            budgets. The “raw” run uses clean stories here.
            None of these numbers are results; replace them with the Colab runs.
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-ink-2">
          <span>
            <span className="text-ink-3">Baseline:</span>{" "}
            <span className="text-ink">
              {base?.params ? `${(base.params / 1e6).toFixed(1)}M parameters` : ""} · d_model {String(base?.config.d_model)} · {String(base?.config.n_layers)} layers ·{" "}
              {base ? `${Math.round(Number(base.config.total_tokens) / 1e6)}M tokens` : ""} · lr {String(base?.config.lr)}
            </span>
          </span>
          <span>
            <span className="text-ink-3">Trained on:</span> <span className="text-ink">{any?.hardware}</span>
          </span>
          <span>
            <span className="text-ink-3">Runs:</span> <span className="text-ink">{Object.keys(runs).length}</span>
          </span>
        </div>
      )}
    </div>
  );
}
