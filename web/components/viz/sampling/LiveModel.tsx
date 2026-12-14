"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Segmented, Slider, StatTile } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, useGuide, type Guide, type Step as GuideStep } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { BpeTokenizer } from "@/lib/bpe";
import { mulberry32 } from "@/lib/math/random";
import { argsortDesc, entropyBits, samplingProbs } from "@/lib/math/sampling";
import { showToken } from "@/lib/samplingData";
import { useSampling } from "./SamplingData";

/**
 * The trained StoryBox model, running in the browser (onnxruntime-web, WebAssembly). Every step recomputes the
 * whole prefix, like `generate(use_cache=False)`: the time per step grows with the length of the text, which is
 * what the KV cache of storybox/model.py avoids.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

type Meta = {
  name: string;
  params: number;
  d_model: number;
  n_layers: number;
  context_length: number;
  vocab_size: number;
  eot_id: number;
  tokens: number | null;
  weights: string;
  bytes: number;
  verification: { prompt: string; max_logit_diff: number; greedy_tokens_identical: string }[];
};

type Step = { id: number; probs: { id: number; p: number }[]; chosenP: number; entropy: number; ms: number; length: number };

type Ort = typeof import("onnxruntime-web/wasm");
type Session = import("onnxruntime-web/wasm").InferenceSession;

const TOPK = ["off", "5", "20", "50", "200"] as const;
const s = (v: unknown) => String(v);

const LIVE_STEPS: GuideStep[] = [
  {
    id: "load",
    do: (
      <>
        Click <b>Load the model</b>. It downloads once and then runs on your own computer.
      </>
    ),
    target: "load",
    check: (e) => e.type === "loaded",
    observe: (e) => <>Loaded: {s(e.params)} million parameters, running right here in your browser.</>,
  },
  {
    id: "next",
    do: (
      <>
        Click <b>Next token</b> three times. Before each click, look at the bars and guess which word comes.
      </>
    ),
    target: "next",
    reveals: ["next"],
    check: (_e, since) => since.filter((x) => x.type === "next").length >= 3,
    observe: (e) => (
      <>
        The last word was “{s(e.tok)}”, drawn with {s(e.p)} probability. The model draws from the bars; it doesn’t always take the top one.
      </>
    ),
  },
  {
    id: "many",
    do: (
      <>
        Click <b>Write 60 tokens</b> and watch the timing chart that appears below the bars.
      </>
    ),
    target: "many",
    reveals: ["many", "reset"],
    check: (e) => e.type === "many",
    observe: (e) => (
      <>
        A step took {s(e.ms0)} ms with {s(e.t0)} tokens of text and {s(e.ms1)} ms with {s(e.t1)}: the browser re-reads the whole text at every step. A
        KV cache would avoid that.
      </>
    ),
  },
  {
    id: "hot",
    do: (
      <>
        Set the <b>temperature</b> to <b>1.5</b>, click <b>Reset</b>, and write 60 tokens again.
      </>
    ),
    target: "tau",
    reveals: ["tau"],
    check: (e) => e.type === "many" && (e.tau as number) >= 1.4,
    observe: (e) => (
      <>
        This time {s(e.low)} of {s(e.n)} words were drawn with less than 10% probability (shaded). A higher temperature means more surprises, and more
        derailments. Now try 0.3.
      </>
    ),
  },
];

export function LiveModel() {
  const { demo } = useSampling();
  const [folder, setFolder] = useState<"model" | "model-demo" | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "missing" | "error">("idle");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const guide = useGuide("samp-live", LIVE_STEPS);
  const ortRef = useRef<Ort | null>(null);
  const sessRef = useRef<Session | null>(null);
  const tokRef = useRef<BpeTokenizer | null>(null);

  // which model exists: the real export, or (on a demo page) the demo model
  useEffect(() => {
    fetch(`${BASE}/data/model/meta.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (m) {
          setFolder("model");
          setMeta(m);
        } else if (demo) {
          fetch(`${BASE}/data/model-demo/meta.json`)
            .then((r) => (r.ok ? r.json() : null))
            .then((md) => {
              if (md) {
                setFolder("model-demo");
                setMeta(md);
                setState((s) => (s === "missing" ? "idle" : s));
              } else setState("missing");
            });
        } else setState("missing");
      })
      .catch(() => setState("missing"));
  }, [demo]);

  const load = useCallback(async () => {
    if (!folder) return;
    setState("loading");
    try {
      const ort = await import("onnxruntime-web/wasm");
      ort.env.wasm.wasmPaths = `${BASE}/ort/`;
      ort.env.wasm.numThreads = 1; // no SharedArrayBuffer on a plain static host
      const tokJson = await fetch(`${BASE}/data/${folder}/tokenizer.json`).then((r) => r.json());
      tokRef.current = new BpeTokenizer(tokJson);
      // download the model with progress
      const resp = await fetch(`${BASE}/data/${folder}/model.onnx`);
      const total = Number(resp.headers.get("content-length")) || meta?.bytes || 0;
      const reader = resp.body!.getReader();
      const chunks: Uint8Array[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        if (total) setProgress(got / total);
      }
      const bytes = new Uint8Array(got);
      let o = 0;
      for (const c of chunks) {
        bytes.set(c, o);
        o += c.length;
      }
      sessRef.current = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
      ortRef.current = ort;
      setState("ready");
      guide.report({ type: "loaded", params: ((meta?.params ?? 0) / 1e6).toFixed(1) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, [folder, meta, guide]);

  if (state === "missing")
    return (
      <div className="not-prose rounded-2xl border border-dashed border-line px-5 py-8 text-center text-ink-3">
        The model has not been exported for the browser yet (<code className="font-mono text-[0.9em]">tools/export_onnx.py</code> →{" "}
        <code className="font-mono text-[0.9em]">public/data/model/</code>).
      </div>
    );

  if (state !== "ready")
    return (
      <GuidedLayout guide={guide}>
      <div className="not-prose rounded-2xl border border-line bg-surface p-6">
        {meta && (
          <div className="mb-4 text-[14.5px] text-ink-2">
            {folder === "model-demo" && <div className="mb-1 font-semibold text-ink">⚠ Demo model (tiny, CPU-trained): layout preview only</div>}
            <span className="text-ink">{meta.name}</span> · {(meta.params / 1e6).toFixed(1)}M parameters · weights {meta.weights} · download{" "}
            {(meta.bytes / 1e6).toFixed(1)} MB + the runtime (14 MB, once)
          </div>
        )}
        <GuideTarget guide={guide} id="load">
          <Button variant="primary" onClick={load} disabled={!folder || state === "loading"}>
            {state === "loading" ? `Loading … ${Math.round(progress * 100)}%` : "Load the model"}
          </Button>
        </GuideTarget>
        {state === "error" && <p className="mt-3 text-[14px] text-critical">Could not load the model: {error}</p>}
        <p className="mt-3 text-[13px] text-ink-3">The model runs on your computer (WebAssembly). Nothing is sent anywhere.</p>
      </div>
      </GuidedLayout>
    );

  return (
    <GuidedLayout guide={guide}>
      <Writer ort={ortRef.current!} session={sessRef.current!} tok={tokRef.current!} meta={meta!} demo={folder === "model-demo"} guide={guide} />
    </GuidedLayout>
  );
}

function Writer({ ort, session, tok, meta, demo, guide }: { ort: Ort; session: Session; tok: BpeTokenizer; meta: Meta; demo: boolean; guide: Guide }) {
  const [prompt, setPrompt] = useState("Once upon a time, there was a little");
  const [ids, setIds] = useState<number[]>([]); // generated ids (after the prompt)
  const [steps, setSteps] = useState<Step[]>([]);
  const [next, setNext] = useState<Step | null>(null); // the distribution for the next token
  const [tau, setTau] = useState(0.8);
  const [topK, setTopK] = useState<(typeof TOPK)[number]>("50");
  const [seed, setSeed] = useState(1);
  const [running, setRunning] = useState(false);
  const [inspect, setInspect] = useState<number | null>(null);
  const stopRef = useRef(false);
  const busy = useRef(false);

  const promptIds = useCallback(() => [meta.eot_id, ...tok.encode(prompt)], [meta.eot_id, tok, prompt]);

  const forward = useCallback(
    async (all: number[]): Promise<{ logits: Float32Array; ms: number }> => {
      const ctx = all.slice(-meta.context_length);
      const input = new ort.Tensor("int64", BigInt64Array.from(ctx.map((v) => BigInt(v))), [1, ctx.length]);
      const t0 = performance.now();
      const out = await session.run({ input_ids: input });
      const ms = performance.now() - t0;
      return { logits: out.logits.data as Float32Array, ms };
    },
    [ort, session, meta.context_length],
  );

  const distribution = useCallback(
    async (all: number[]): Promise<{ probs: number[]; ms: number }> => {
      const { logits, ms } = await forward(all);
      const probs = samplingProbs(logits, { temperature: tau, topK: topK === "off" ? null : Number(topK) });
      return { probs, ms };
    },
    [forward, tau, topK],
  );

  const summarise = (probs: number[], ms: number, length: number, id = -1): Step => {
    const order = argsortDesc(probs).slice(0, 12);
    return { id, probs: order.map((i) => ({ id: i, p: probs[i] })), chosenP: id >= 0 ? probs[id] : 0, entropy: entropyBits(probs), ms, length };
  };

  // the distribution for the next token, whenever the text or the settings change
  const refreshNext = useCallback(
    async (gen: number[]) => {
      const all = [...promptIds(), ...gen];
      const { probs, ms } = await distribution(all);
      setNext(summarise(probs, ms, all.length));
    },
    [promptIds, distribution],
  );

  useEffect(() => {
    if (!running && !busy.current) refreshNext(ids);
    // recompute only when the text or the settings change, not while a run is writing
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt, tau, topK, ids.length]);

  const step = useCallback(
    async (gen: number[]): Promise<{ next: number[] | null; id: number; p: number; ms: number; length: number }> => {
      const all = [...promptIds(), ...gen];
      const { probs, ms } = await distribution(all);
      const rand = mulberry32(seed * 100_003 + gen.length);
      let r = rand();
      let id = probs.length - 1;
      for (let i = 0; i < probs.length; i++) {
        r -= probs[i];
        if (r <= 0) {
          id = i;
          break;
        }
      }
      setSteps((st) => [...st, summarise(probs, ms, all.length, id)]);
      return { next: id === meta.eot_id ? null : [...gen, id], id, p: probs[id], ms, length: all.length };
    },
    [promptIds, distribution, seed, meta.eot_id],
  );

  const one = async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await step(ids);
    busy.current = false;
    if (r.next) setIds(r.next);
    else setIds((x) => [...x, meta.eot_id]);
    guide.report({ type: "next", tok: tok.tokenText(r.id).trim() || tok.tokenText(r.id), p: `${(r.p * 100).toFixed(1)}%` });
  };

  const many = async (n: number) => {
    if (busy.current) return;
    busy.current = true;
    stopRef.current = false;
    setRunning(true);
    let g: number[] | null = ids;
    const done: { ms: number; length: number; p: number }[] = [];
    for (let i = 0; i < n && g && !stopRef.current; i++) {
      const r = await step(g);
      g = r.next;
      done.push(r);
      if (g) setIds(g);
      await new Promise((res) => setTimeout(res, 0));
    }
    if (!g) setIds((x) => [...x, meta.eot_id]);
    setRunning(false);
    busy.current = false;
    if (done.length >= 10) {
      const a = done[1];
      const b = done[done.length - 1];
      guide.report({ type: "many", tau, ms0: a.ms.toFixed(0), t0: a.length, ms1: b.ms.toFixed(0), t1: b.length, low: done.filter((d) => d.p < 0.1).length, n: done.length });
    }
  };

  const reset = () => {
    stopRef.current = true;
    setIds([]);
    setSteps([]);
    setInspect(null);
  };

  const finished = ids[ids.length - 1] === meta.eot_id;
  const shown = inspect !== null ? steps[inspect] : next;
  const maxP = Math.max(0.05, ...(shown?.probs.map((x) => x.p) ?? [0]));
  const timing = steps.map((s) => ({ x: s.length, y: s.ms }));

  return (
    <div className="not-prose rounded-2xl border border-line bg-surface p-5">
      {demo && <div className="mb-3 text-[13.5px] font-semibold text-ink">⚠ Demo model (tiny, CPU-trained): layout preview only</div>}
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <label className="block">
          <span className="mb-1 block text-[14px] text-ink-2">Prompt</span>
          <input
            value={prompt}
            onChange={(e) => {
              setPrompt(e.target.value);
              reset();
            }}
            className="sb-focus w-full rounded-lg border border-line bg-surface-2 px-3 py-2 text-[16px] text-ink"
          />
        </label>
        <div className="flex items-end gap-2">
          <GuideTarget guide={guide} id="next">
            <Button variant="primary" onClick={one} disabled={running || finished}>
              Next token
            </Button>
          </GuideTarget>
          <GuideTarget guide={guide} id="many">
            {running ? (
              <Button onClick={() => (stopRef.current = true)}>Stop</Button>
            ) : (
              <Button onClick={() => many(60)} disabled={finished}>
                Write 60 tokens
              </Button>
            )}
          </GuideTarget>
          <GuideTarget guide={guide} id="reset">
            <Button variant="ghost" onClick={reset}>
              Reset
            </Button>
          </GuideTarget>
        </div>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <GuideTarget guide={guide} id="tau" block className="p-1">
          <Slider label="temperature" value={tau} min={0} max={2} step={0.05} onChange={setTau} format={(v) => (v === 0 ? "0 (greedy)" : v.toFixed(2))} />
        </GuideTarget>
        {(guide.complete || guide.free) && (
          <>
            <Segmented label="top-k" size="sm" value={topK} onChange={setTopK} options={TOPK.map((k) => ({ value: k, label: k }))} />
            <Slider label="random seed" value={seed} min={1} max={50} onChange={(v) => { setSeed(v); reset(); }} />
          </>
        )}
      </div>

      <div className="mt-5 rounded-xl border border-line bg-surface-2 p-4 text-[16.5px] leading-[1.9]">
        <span className="text-ink-2">{prompt}</span>
        {ids.map((id, i) =>
          id === meta.eot_id ? (
            <span key={i} className="ml-1 rounded bg-surface px-1 font-mono text-[12px] text-ink-3">end of story</span>
          ) : (
            <span
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => setInspect(inspect === i ? null : i)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setInspect(inspect === i ? null : i))}
              className="sb-focus cursor-pointer rounded-[3px] whitespace-pre-wrap text-ink transition-colors"
              style={{
                background: inspect === i ? "var(--q-soft)" : steps[i] && steps[i].chosenP < 0.1 ? "var(--k-soft)" : undefined,
                boxShadow: inspect === i ? "inset 0 -2px 0 var(--q)" : undefined,
              }}
              title={steps[i] ? `p = ${(steps[i].chosenP * 100).toFixed(1)}%` : undefined}
            >
              {tok.tokenText(id)}
            </span>
          ),
        )}
        {!finished && <span className="ml-0.5 inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-ink-3" />}
      </div>
      <div className="mt-1.5 text-[12.5px] text-ink-3">
        Click a generated token to see the distribution it was drawn from. Shaded: chosen with less than 10% probability.
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-[1fr_300px]">
        <div>
          <div className="mb-2 text-[14px] font-semibold text-ink">
            {inspect !== null ? `The distribution at step ${inspect + 1}` : "The distribution for the next token"}
            {shown && <span className="ml-2 font-normal text-ink-3">entropy {shown.entropy.toFixed(2)} bits</span>}
          </div>
          <ul className="space-y-1">
            {shown?.probs.map(({ id, p }) => (
              <li key={id} className="grid grid-cols-[110px_1fr_60px] items-center gap-2 text-[14px]">
                <span className="truncate text-right font-mono text-ink">{showToken(tok.tokenText(id))}</span>
                <span className="relative h-[16px] rounded-r-[4px] bg-surface-2">
                  <span
                    className="absolute inset-y-0 left-0 rounded-r-[4px]"
                    style={{ width: `${(p / maxP) * 100}%`, background: inspect !== null && id === shown.id ? "var(--k)" : "var(--q)" }}
                  />
                </span>
                <span className="text-right font-mono tabular-nums text-ink-2">{(p * 100).toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <StatTile label="time per step" value={shown ? `${shown.ms.toFixed(0)} ms` : "–"} sub={shown ? `for ${shown.length} tokens of context` : ""} />
          <StatTile label="model" value={`${(meta.params / 1e6).toFixed(1)}M`} sub={`${meta.n_layers} layers · d_model ${meta.d_model} · ${meta.weights}`} />
        </div>
      </div>

      {timing.length > 4 && (
        <div className="mt-5">
          <LineChart
            title="Time per step without a KV cache"
            series={[{ id: "t", label: "ms per step", color: "var(--q)", mode: "markers", points: timing }]}
            height={200}
            xLabel="tokens in the context"
            yLabel="ms"
            xFormat={(v) => String(Math.round(v))}
            yFormat={(v) => v.toFixed(0)}
            caption="Every step recomputes the whole text so far (like generate(use_cache=False)). The KV cache in storybox/model.py stores the keys and values of earlier tokens, so that each step only processes the new one."
          />
        </div>
      )}
      <details className="mt-4 text-[13px] text-ink-3">
        <summary className="cursor-pointer">How faithful is the browser model?</summary>
        <p className="mt-1">
          Exported with <code className="font-mono">tools/export_onnx.py</code>, weights {meta.weights}. Checked against PyTorch: largest logit difference{" "}
          {Math.max(...meta.verification.map((v) => v.max_logit_diff)).toFixed(3)}; greedy continuations identical for{" "}
          {meta.verification.map((v) => v.greedy_tokens_identical).join(", ")} tokens. A near-tie between two tokens can flip, after which the texts
          differ.
        </p>
      </details>
    </div>
  );
}
