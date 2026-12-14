"use client";

import { useMemo, useState } from "react";
import { CodeStrip } from "@/components/ui/CodeStrip";
import { Segmented, Slider, StatTile, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart, type Series } from "@/components/viz/LineChart";
import { argsortDesc, atLeastOnce, entropyBits, samplingProbs, softmax } from "@/lib/math/sampling";
import { showToken, type SamplingData } from "@/lib/samplingData";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";
import { useSampling } from "./SamplingData";

const pc = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const str = (v: unknown) => String(v);

/** A token, its leading space shown as a faint ␣. */
function Tok({ s }: { s: string }) {
  const t = showToken(s);
  return t.startsWith("␣") ? (
    <>
      <span className="text-ink-3 opacity-60">␣</span>
      {t.slice(1)}
    </>
  ) : (
    <>{t}</>
  );
}

/** A token as plain text for sentences: “girl”. */
const word = (data: SamplingData, id: number) => showToken(data.vocab[id]).replace(/^␣/, "");

function NeedsData({ children }: { children: (d: SamplingData) => React.ReactNode }) {
  const { status, data } = useSampling();
  if (status !== "ready" || !data)
    return <div className="not-prose rounded-2xl border border-dashed border-line px-5 py-10 text-center text-ink-3">The model’s data is not loaded yet (see the note at the top of the page).</div>;
  return <>{children(data)}</>;
}

function PromptPicker({ data, value, onChange }: { data: SamplingData; value: number; onChange: (i: number) => void }) {
  return (
    <div>
      <div className="mb-1 text-[14px] text-ink-2">The text so far</div>
      <div className="flex flex-wrap gap-1.5">
        {data.prompts.map((p, i) => (
          <button
            key={i}
            onClick={() => onChange(i)}
            className={`sb-focus rounded-lg border px-2.5 py-1.5 text-left text-[13.5px] transition-colors ${
              i === value ? "border-q bg-[var(--q-soft)] text-ink" : "border-line bg-surface text-ink-2 hover:text-ink"
            }`}
            title={p.note}
          >
            {p.text ? `“${p.text} …”` : "(start of a story)"}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------
   Scene 1: temperature
   ------------------------------------------------------------------------------------------------------------------ */

const TEMP_STEPS: Step[] = [
  {
    id: "cool",
    do: (
      <>
        Drag the <b>temperature</b> slider down to <b>0.5</b>. Watch the top bar.
      </>
    ),
    target: "tau",
    reveals: ["tau"],
    check: (e) => e.type === "tau" && Math.abs((e.tau as number) - 0.5) <= 0.051,
    observe: (e) => (
      <>
        “{str(e.tok)}” rose from {str(e.p1)} at temperature 1 to {str(e.p)} now. Below 1, the likely tokens get even likelier.
      </>
    ),
  },
  {
    id: "hot",
    do: (
      <>
        Now drag it up to <b>1.5</b>.
      </>
    ),
    target: "tau",
    check: (e) => e.type === "tau" && (e.tau as number) >= 1.45,
    observe: (e) => (
      <>
        The bars flatten: “{str(e.tok)}” falls to {str(e.p)}, and the entropy rises to {str(e.H)} bits. Unlikely tokens now get real chances.
      </>
    ),
  },
  {
    id: "zero",
    do: (
      <>
        Drag it all the way down to <b>0</b>.
      </>
    ),
    target: "tau",
    check: (e) => e.type === "tau" && e.tau === 0,
    observe: () => <>All the probability sits on one token. This is greedy decoding: the model would write the same story every time.</>,
  },
  {
    id: "prompt",
    do: (
      <>
        Set the temperature back to about 1, then pick another beginning, for example <b>“The dog wagged its …”</b>.
      </>
    ),
    target: "prompts",
    reveals: ["prompts"],
    check: (e) => e.type === "prompt" && Math.abs((e.tau as number) - 1) <= 0.15,
    observe: (e) => (
      <>
        After “{str(e.text)}”, the favourite “{str(e.tok)}” has {str(e.p)} (entropy {str(e.H)} bits). How sure the model is depends on the text so far.
      </>
    ),
  },
];

export function TemperatureView() {
  return <NeedsData>{(d) => <Temperature data={d} />}</NeedsData>;
}

function Temperature({ data }: { data: SamplingData }) {
  const guide = useGuide("samp-temp", TEMP_STEPS);
  const [pi, setPi] = useUrlState("tp", 2, parseNum(0, data.prompts.length - 1));
  const [tau, setTau] = useUrlState("t", 1, parseNum(0, 2));
  const [nb1, setNb1] = useState(false);
  const prompt = data.prompts[pi];
  const order = useMemo(() => argsortDesc(prompt.logits), [prompt]);
  const p = useMemo(() => samplingProbs(prompt.logits, { temperature: tau }), [prompt, tau]);
  const p1 = useMemo(() => softmax(prompt.logits), [prompt]);
  const H = entropyBits(p);
  const top = order.slice(0, 12);
  const rest = 1 - top.reduce((s, i) => s + p[i], 0);
  const maxP = Math.max(p[order[0]], 0.05);

  const summary = (logits: number[], t: number) => {
    const o = argsortDesc(logits);
    const q = samplingProbs(logits, { temperature: t });
    const q1 = softmax(logits);
    return { tok: word(data, o[0]), p: pc(q[o[0]]), p1: pc(q1[o[0]]), H: entropyBits(q).toFixed(2) };
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <GuideTarget guide={guide} id="prompts" block className="mb-4 p-1">
          <PromptPicker
            data={data}
            value={pi}
            onChange={(i) => {
              setPi(i);
              guide.report({ type: "prompt", text: data.prompts[i].text || "(start)", tau, ...summary(data.prompts[i].logits, 1) });
            }}
          />
        </GuideTarget>
        <div className="grid gap-5 @container md:grid-cols-[1fr_230px]">
          <div>
            <div className="mb-2 text-[14px] text-ink-2">
              What comes after “{prompt.text || "(start of a story)"}”? The model’s probabilities at temperature {tau === 0 ? "0" : tau.toFixed(2)}:
            </div>
            <ul className="space-y-1" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {top.map((i) => (
                <li key={i} className="grid grid-cols-[96px_1fr_58px] items-center gap-2 text-[14px]">
                  <span className="truncate text-right font-mono text-ink" title={JSON.stringify(data.vocab[i])}>
                    <Tok s={data.vocab[i]} />
                  </span>
                  <span className="relative h-[18px] rounded-r-[4px] bg-surface-2">
                    <span className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width] duration-300" style={{ width: `${(p[i] / maxP) * 100}%`, background: "var(--q)" }} />
                  </span>
                  <span className="text-right font-mono tabular-nums text-ink-2">{(p[i] * 100).toFixed(p[i] < 0.001 ? 3 : 1)}%</span>
                </li>
              ))}
              <li className="grid grid-cols-[96px_1fr_58px] items-center gap-2 text-[14px]">
                <span className="text-right text-[13px] text-ink-3">{(data.vocab.length - top.length).toLocaleString("en")} others</span>
                <span className="relative h-[18px] rounded-r-[4px] bg-surface-2">
                  <span className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width] duration-300" style={{ width: `${Math.min(100, (rest / maxP) * 100)}%`, background: "var(--axis)" }} />
                </span>
                <span className="text-right font-mono tabular-nums text-ink-2">{(rest * 100).toFixed(1)}%</span>
              </li>
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <GuideTarget guide={guide} id="tau" block className="p-1">
              <Slider
                label="temperature"
                value={tau}
                min={0}
                max={2}
                step={0.05}
                onChange={(v) => {
                  setTau(v);
                  guide.report({ type: "tau", tau: v, ...summary(prompt.logits, v) });
                }}
                format={(v) => (v === 0 ? "0 (greedy)" : v.toFixed(2))}
              />
            </GuideTarget>
            <StatTile label="entropy (spread)" value={`${H.toFixed(2)} bits`} sub={`like choosing among ${Math.pow(2, H) < 100 ? Math.pow(2, H).toFixed(1) : Math.round(Math.pow(2, H)).toLocaleString("en")} equally likely tokens`} />
            <StatTile label="most likely token" value={pc(p[order[0]])} sub={`“${word(data, order[0])}”, at temperature 1: ${pc(p1[order[0]])}`} />
            {(guide.complete || guide.free) && <Toggle label="Compare with Notebook 1: p^(1/τ)" checked={nb1} onChange={setNb1} />}
          </div>
        </div>
        {nb1 && tau > 0 && <Nb1Table data={data} order={order} p1={p1} p={p} tau={tau} />}
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "probability of that token coming next" },
            { sym: Sym.box("var(--axis)"), label: "all other 8,000+ tokens together" },
            { sym: <span className="font-mono text-[11px] text-ink-3">␣</span>, label: "the token starts with a space" },
          ]}
        />
        <details className="mt-4 rounded-xl border border-line">
          <summary className="sb-focus cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium text-ink">In the code: sample_next</summary>
          <div className="p-3">
            <CodeStrip source="storybox/generate.py · sample_next" code={`logits = logits / temperature\nprobs = F.softmax(logits, dim=-1)\nreturn torch.multinomial(probs, 1, generator=generator).squeeze(-1)`} />
          </div>
        </details>
      </div>
    </GuidedLayout>
  );
}

function Nb1Table({ data, order, p1, p, tau }: { data: SamplingData; order: number[]; p1: number[]; p: number[]; tau: number }) {
  const z = p1.reduce((s, v) => s + Math.pow(v, 1 / tau), 0);
  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-[13.5px]">
        <thead className="bg-surface-2 text-left text-ink-2">
          <tr>
            <th className="px-3 py-1.5 font-medium">token</th>
            <th className="px-3 py-1.5 font-medium">at temperature 1</th>
            <th className="px-3 py-1.5 font-medium">Notebook 1: p^(1/τ), rescaled</th>
            <th className="px-3 py-1.5 font-medium">Notebook 4: softmax(logits / τ)</th>
          </tr>
        </thead>
        <tbody className="font-mono tabular-nums">
          {order.slice(0, 5).map((i) => (
            <tr key={i} className="border-t border-line">
              <td className="px-3 py-1">
                <Tok s={data.vocab[i]} />
              </td>
              <td className="px-3 py-1">{p1[i].toFixed(5)}</td>
              <td className="px-3 py-1">{(Math.pow(p1[i], 1 / tau) / z).toFixed(5)}</td>
              <td className="px-3 py-1 text-ink">{p[i].toFixed(5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-3 py-2 text-[13px] text-ink-2">
        The last two columns are equal: e<sup>ℓ/τ</sup> = (e<sup>ℓ</sup>)<sup>1/τ</sup>, so dividing the logits by τ is the same as raising the probabilities to the power 1/τ.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------
   Scene 2: top-k vs top-p
   ------------------------------------------------------------------------------------------------------------------ */

const CUT_STEPS: Step[] = [
  {
    id: "k5",
    do: (
      <>
        Move <b>k</b> down to <b>5</b>. Compare the “removed” numbers of the two texts.
      </>
    ),
    target: "k",
    reveals: ["k"],
    check: (e) => e.type === "k" && (e.k as number) <= 5,
    observe: (e) => (
      <>
        With k = {str(e.k)}, the confident text loses only {str(e.r0)} of its probability, but the open text loses {str(e.r1)}: perfectly good next words are cut
        away.
      </>
    ),
  },
  {
    id: "k100",
    do: (
      <>
        Now move <b>k</b> up to <b>100</b>.
      </>
    ),
    target: "k",
    check: (e) => e.type === "k" && (e.k as number) >= 100,
    observe: (e) => (
      <>
        Now the confident text keeps {str(e.k)} tokens, though all but its first 5 together carry only {str(e.beyond5)}: a pile of unlikely tokens the sampler can still draw.
        No single k suits both texts.
      </>
    ),
  },
  {
    id: "topp",
    do: (
      <>
        Switch to <b>top-p</b>. It keeps the most likely tokens until they reach 90% probability.
      </>
    ),
    target: "mode",
    reveals: ["mode"],
    check: (e) => e.type === "mode" && e.mode === "p",
    observe: (e) => (
      <>
        Top-p keeps {str(e.n0)} token(s) for the confident text and {str(e.n1)} for the open one. The cut adapts to how sure the model is.
      </>
    ),
  },
];

function cutStats(prompt: SamplingData["prompts"][number], settings: { temperature: number; topK?: number; topP?: number }) {
  const p1 = softmax(prompt.logits);
  const order = argsortDesc(prompt.logits);
  const filtered = samplingProbs(prompt.logits, settings);
  const kept = order.filter((i) => filtered[i] > 0);
  const keptMass = kept.reduce((s, i) => s + p1[i], 0);
  const top5 = order.slice(0, 5).reduce((s, i) => s + p1[i], 0);
  return { p1, order, filtered, kept, keptMass, beyond5: Math.max(0, keptMass - top5) };
}

export function TopKPView() {
  return <NeedsData>{(d) => <TopKP data={d} />}</NeedsData>;
}

function TopKP({ data }: { data: SamplingData }) {
  const guide = useGuide("samp-topk", CUT_STEPS);
  const [mode, setMode] = useUrlState<"k" | "p">("mode", "k", (s) => (s === "k" || s === "p" ? s : undefined));
  const [k, setK] = useUrlState("k", 50, parseNum(1, 200));
  const [topP, setTopP] = useUrlState("p", 0.9, parseNum(0.5, 0.99));
  const byEntropy = [...data.prompts.keys()].sort((a, b) => data.prompts[a].entropy_bits - data.prompts[b].entropy_bits);
  const panels = [byEntropy[0], byEntropy[byEntropy.length - 1]];
  const settings = mode === "k" ? { temperature: 1, topK: k } : { temperature: 1, topP };

  const onK = (v: number) => {
    setK(v);
    const s0 = cutStats(data.prompts[panels[0]], { temperature: 1, topK: v });
    const s1 = cutStats(data.prompts[panels[1]], { temperature: 1, topK: v });
    guide.report({ type: "k", k: v, r0: pc(1 - s0.keptMass), r1: pc(1 - s1.keptMass), beyond5: pc(s0.beyond5) });
  };
  const onMode = (m: "k" | "p") => {
    setMode(m);
    const st = m === "k" ? { temperature: 1, topK: k } : { temperature: 1, topP };
    guide.report({ type: "mode", mode: m, n0: cutStats(data.prompts[panels[0]], st).kept.length, n1: cutStats(data.prompts[panels[1]], st).kept.length });
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-5">
          <GuideTarget guide={guide} id="mode" className="p-1">
            <Segmented value={mode} onChange={onMode} options={[{ value: "k", label: "top-k" }, { value: "p", label: "top-p" }]} />
          </GuideTarget>
          <GuideTarget guide={guide} id="k" className="min-w-[260px] flex-1 p-1">
            {mode === "k" ? (
              <Slider label="k: keep the k most likely tokens" value={k} min={1} max={200} onChange={onK} />
            ) : (
              <Slider label="p: keep tokens until they reach this probability" value={topP} min={0.5} max={0.99} step={0.01} onChange={setTopP} format={(v) => v.toFixed(2)} />
            )}
          </GuideTarget>
        </div>
        <div className="mt-5 grid gap-5 @container lg:grid-cols-2">
          {panels.map((pi, j) => (
            <CutPanel key={pi} data={data} pi={pi} label={j === 0 ? "A text where the model is sure" : "A text where the model is unsure"} settings={settings} />
          ))}
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "kept: the sampler may draw it" },
            { sym: Sym.box("var(--axis)"), label: "cut away" },
            { sym: <span className="inline-block h-3 w-0.5 bg-critical" aria-hidden />, label: "where the cut falls" },
          ]}
        />
        <details className="mt-4 rounded-xl border border-line">
          <summary className="sb-focus cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium text-ink">In the code: top-k in sample_next, top_p_filter</summary>
          <div className="p-3">
            <CodeStrip
              source="storybox/generate.py"
              code={`kth = torch.topk(logits, top_k).values[:, -1:]          # the k-th largest logit\nlogits = logits.masked_fill(logits < kth, float("-inf"))\n# top_p_filter: sort, cumulative sum, cut where the mass before a token exceeds top_p`}
            />
          </div>
        </details>
      </div>
    </GuidedLayout>
  );
}

function CutPanel({ data, pi, label, settings }: { data: SamplingData; pi: number; label: string; settings: { temperature: number; topK?: number; topP?: number } }) {
  const prompt = data.prompts[pi];
  const { p1, order, filtered, kept, keptMass } = cutStats(prompt, settings);
  const show = order.slice(0, 40);
  const maxP = p1[order[0]];
  const removedFirst = order.slice(kept.length, kept.length + 5);

  return (
    <div className="rounded-xl border border-line bg-surface-2 p-4">
      <div className="text-[12.5px] font-medium uppercase tracking-wide text-ink-3">{label}</div>
      <div className="mt-0.5 text-[15px] text-ink">
        “{prompt.text} …” <span className="text-[13px] text-ink-3">entropy {prompt.entropy_bits.toFixed(1)} bits</span>
      </div>
      <svg viewBox="0 0 400 120" className="mt-3 w-full" role="img" aria-label={`${kept.length} tokens kept, ${pc(keptMass)} of the probability`}>
        {show.map((i, r) => {
          const h = Math.max(1.5, (p1[i] / maxP) * 104);
          const isKept = filtered[i] > 0;
          return <rect key={i} x={r * 10 + 1} y={110 - h} width={8} height={h} rx={2} fill={isKept ? "var(--q)" : "var(--axis)"} />;
        })}
        {kept.length < 40 && <line x1={kept.length * 10} x2={kept.length * 10} y1={0} y2={114} stroke="var(--critical)" strokeWidth={1.5} />}
        <line x1={0} x2={400} y1={110.5} y2={110.5} stroke="var(--axis)" />
      </svg>
      <div className="mt-1 text-[12px] text-ink-3">its 40 most likely next tokens, sorted{kept.length >= 40 ? " (the cut lies further right)" : ""}</div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatTile label="kept" value={kept.length.toLocaleString("en")} sub="tokens" />
        <StatTile label="kept" value={pc(keptMass)} sub="of the probability" />
        <StatTile label="removed" value={pc(1 - keptMass)} sub="of the probability" />
      </div>
      <div className="mt-3 text-[13px] text-ink-2">
        First tokens the cut removes:{" "}
        {removedFirst.map((i) => (
          <span key={i} className="mr-1.5 inline-block rounded border border-line bg-surface px-1 font-mono text-[12.5px] text-ink">
            <Tok s={data.vocab[i]} />
            <span className="ml-1 text-ink-3">{(p1[i] * 100).toFixed(2)}%</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------------------------
   Scene 3: rare tokens add up
   ------------------------------------------------------------------------------------------------------------------ */

const COMPOUND_STEPS: Step[] = [
  {
    id: "hover",
    do: <>In the story, point at (or tap) one of the marked words.</>,
    target: "story",
    check: (e) => e.type === "tok" && e.out === true,
    observe: (e) => (
      <>
        The model ranked that word number {str(e.rank)} and gave it {str(e.p)}. Top-k = {str(e.k)} would have forbidden it. Does it fit the story anyway?
      </>
    ),
  },
  {
    id: "cool",
    do: (
      <>
        Set the <b>temperature</b> to <b>0.7</b>.
      </>
    ),
    target: "temp",
    reveals: ["temp"],
    check: (e) => e.type === "temp" && e.t === 0.7,
    observe: (e) => (
      <>
        At temperature 0.7 the tail outside the top {str(e.k)} shrinks to {str(e.mean)} per step, and the chance of at least one tail token in the story falls to {str(e.P)}.
      </>
    ),
  },
  {
    id: "k5",
    do: (
      <>
        Now set <b>k = 5</b> (“the tail = everything outside the top 5”).
      </>
    ),
    target: "k",
    reveals: ["k"],
    check: (e) => e.type === "k" && e.k === 5,
    observe: (e) => (
      <>
        Outside the top 5 lies {str(e.mean)} per step on average. Over {str(e.n)} steps, at least one such token is practically certain ({str(e.P)}).
      </>
    ),
  },
];

export function CompoundView() {
  return <NeedsData>{(d) => <Compound data={d} />}</NeedsData>;
}

function Compound({ data }: { data: SamplingData }) {
  const guide = useGuide("samp-compound", COMPOUND_STEPS);
  const [path, setPath] = useUrlState("story", 0, parseNum(0, data.paths.length - 1));
  const [ti, setTi] = useUrlState("ti", Math.max(0, data.temperatures.indexOf(1)), parseNum(0, data.temperatures.length - 1));
  const [ki, setKi] = useUrlState("ki", Math.max(0, data.ks.indexOf(50)), parseNum(0, data.ks.length - 1));
  const steps = data.paths[path].steps;
  const k = data.ks[ki];
  const tailsAt = (t: number, kk: number) => steps.map((s) => s.tail[t][kk]);
  const tails = tailsAt(ti, ki);
  const meanTail = tails.reduce((a, b) => a + b, 0) / Math.max(1, tails.length);
  const outside = steps.filter((s) => s.rank > k).length;
  const stat = (t: number, kk: number) => {
    const ts = tailsAt(t, kk);
    return { mean: pc(ts.reduce((a, b) => a + b, 0) / Math.max(1, ts.length), 2), P: pc(atLeastOnce(ts)), n: ts.length };
  };

  const series: Series[] = useMemo(() => {
    const mk = (pathIdx: number, color: string, label: string, width: number, hide = false): Series => {
      const ts = data.paths[pathIdx].steps.map((s) => s.tail[ti][ki]);
      return { id: `p${pathIdx}`, label, color, width, hideInLegend: hide, points: ts.map((_, n) => ({ x: n + 1, y: atLeastOnce(ts.slice(0, n + 1)) })) };
    };
    const others = data.paths.map((_, i) => i).filter((i) => i !== path);
    return [
      ...others.map((i, j) => mk(i, "var(--axis)", "the other stories", 1.4, j > 0)),
      mk(path, "var(--q)", "this story", 2.6),
      {
        id: "approx",
        label: "if every step had the average tail",
        color: "var(--k)",
        dash: "5 4",
        width: 2,
        points: tails.map((_, n) => ({ x: n + 1, y: 1 - Math.pow(1 - meanTail, n + 1) })),
      },
    ];
  }, [data, path, ti, ki, tails, meanTail]);

  const advanced = guide.complete || guide.free;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-5">
          {advanced && (
            <Segmented label="story" size="sm" value={path} onChange={setPath} options={data.paths.map((_, i) => ({ value: i, label: `${i + 1}` }))} />
          )}
          <GuideTarget guide={guide} id="temp" className="p-1">
            <Segmented
              label="temperature"
              size="sm"
              value={ti}
              onChange={(v) => {
                setTi(v);
                guide.report({ type: "temp", t: data.temperatures[v], k, ...stat(v, ki) });
              }}
              options={data.temperatures.map((t, i) => ({ value: i, label: String(t) }))}
            />
          </GuideTarget>
          <GuideTarget guide={guide} id="k" className="p-1">
            <Segmented
              label="tail = everything outside the top k, k ="
              size="sm"
              value={ki}
              onChange={(v) => {
                setKi(v);
                guide.report({ type: "k", k: data.ks[v], ...stat(ti, v) });
              }}
              options={data.ks.map((kk, i) => ({ value: i, label: String(kk) }))}
            />
          </GuideTarget>
        </div>

        <GuideTarget guide={guide} id="story" block className="mt-5">
          <div className="text-[13px] text-ink-3">A story the model wrote at temperature 1, without top-k:</div>
          <div className="mt-1 rounded-xl border border-line bg-surface-2 p-4 text-[15.5px] leading-[1.9]">
            <span className="text-ink-3">{data.paths[path].prompt}</span>
            {steps.map((s, i) => {
              const out = s.rank > k;
              const enter = () => guide.report({ type: "tok", out, rank: s.rank, p: pc(s.p, 2), k });
              return (
                <span
                  key={i}
                  title={`ranked ${s.rank}, probability ${(s.p * 100).toFixed(2)}%`}
                  className="rounded-[3px] whitespace-pre-wrap"
                  style={out ? { background: "var(--k-soft)", boxShadow: "inset 0 -2px 0 var(--k)", cursor: "help" } : undefined}
                  onMouseEnter={enter}
                  onClick={enter}
                >
                  {data.vocab[s.id] === "<|endoftext|>" ? " ⏹" : data.vocab[s.id]}
                </span>
              );
            })}
          </div>
          <div className="mt-1.5 text-[13px] text-ink-2">
            {outside} of {steps.length} words were drawn from outside the top {k} (marked).
          </div>
        </GuideTarget>

        <div className="mt-5 grid grid-cols-2 gap-2 md:grid-cols-3">
          <StatTile label="average tail per step" value={pc(meanTail, 2)} sub={`outside the top ${k}, temperature ${data.temperatures[ti]}`} />
          <StatTile label="≥ 1 tail token in the story" value={pc(atLeastOnce(tails))} sub={`over its ${steps.length} steps`} />
          <StatTile label="the same, rough estimate" value={pc(1 - Math.pow(1 - meanTail, steps.length))} sub="if every step had the average tail" />
        </div>
        <div className="mt-5">
          <LineChart
            title="Chance that at least one token came from the tail, after N steps"
            series={series}
            height={250}
            xLabel="steps N"
            yLabel="probability"
            yDomain={[0, 1]}
            xFormat={(v) => String(Math.round(v))}
            yFormat={(v) => `${Math.round(v * 100)}%`}
            caption="1 − (1 − tail₁)(1 − tail₂)…(1 − tail_N): the chance of avoiding the tail is a product, and it shrinks quickly."
          />
        </div>
        <ReadKey
          items={[
            { sym: <span className="rounded-[3px] px-1 text-[12px]" style={{ background: "var(--k-soft)", boxShadow: "inset 0 -2px 0 var(--k)" }}>word</span>, label: "drawn from outside the top k" },
            { sym: Sym.arrow("var(--q)"), label: "this story, step by step" },
          ]}
        />
      </div>
    </GuidedLayout>
  );
}

