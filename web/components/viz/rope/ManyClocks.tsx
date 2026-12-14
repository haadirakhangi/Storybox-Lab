"use client";

import { useEffect, useMemo, useState } from "react";
import { Button, Segmented, Slider, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart, type Series } from "@/components/viz/LineChart";
import { normals } from "@/lib/math/random";
import { add, dot, pairScore, ropeScore, ropeSpeeds, sinusoidalPosition } from "@/lib/math/rope";
import { parseBool, parseChoice, parseNum, serBool, useUrlState } from "@/lib/state/useUrlState";

/**
 * Scene 3: all pairs of a head vector at once. Every pair is a clock hand that turns with its own speed. Below: the
 * score of one query and one key as a function of their distance, for three positions of the query (the plot of
 * NB4 cell 9). With RoPE the three curves coincide; with an added (absolute) position vector they do not.
 */

const HEAD_DIMS = ["8", "16", "64"] as const;
const QUERY_POSITIONS = [20, 40, 60];
const STYLES: Pick<Series, "mode" | "marker" | "color" | "width">[] = [
  { mode: "line", color: "var(--q)", width: 2.5 },
  { mode: "markers", marker: "circle", color: "var(--k)" },
  { mode: "markers", marker: "cross", color: "var(--v)" },
];

const STEPS: Step[] = [
  {
    id: "play",
    do: (
      <>
        Press <b>▶ Play</b> and watch the four clocks for a few seconds.
      </>
    ),
    target: "play",
    reveals: ["play"],
    check: (e) => e.type === "pos" && (e.pos as number) >= 25,
    observe: (e) => (
      <>
        At position {String(e.pos)}, pair 0 has already turned {String(e.turns0)} full times, while pair 3 has barely moved ({String(e.deg3)}). Every pair
        turns at its own speed: the first fast, the last slowly.
      </>
    ),
  },
  {
    id: "hover",
    do: <>Below the clocks, move the mouse along the chart (or tap it). The box lists the three scores at that distance.</>,
    target: "chart",
    reveals: ["chart"],
    check: (e) => e.type === "hover",
    observe: (e) => (
      <>
        At distance {String(e.d)}, the query at position 20, 40 and 60 gets the same score each time ({String(e.v)}). That is why the line, the dots and
        the crosses lie on top of each other.
      </>
    ),
  },
  {
    id: "abs",
    do: (
      <>
        Switch on <b>add a position vector instead</b>: the way of adding position that Notebook 2 used.
      </>
    ),
    target: "abs",
    reveals: ["abs"],
    check: (e) => e.type === "abs" && e.on === true,
    observe: () => (
      <>The three curves split apart. Now the same two words get different scores depending on where they stand, not only on how far apart they are.</>
    ),
  },
  {
    id: "pair0",
    do: (
      <>
        Switch it off again, then pick <b>pair 0</b> above the chart: the contribution of the fastest pair alone.
      </>
    ),
    target: "only",
    reveals: ["only"],
    check: (e) => e.type === "only" && e.only === "0" && e.abs === false,
    observe: () => (
      <>
        Pair 0 alone repeats every 6.3 positions (one full turn), so distance 1 and distance 7 look almost the same to it. The slow pairs don’t repeat
        over short texts. Together the pairs tell every distance apart, like the second, minute and hour hands of a clock.
      </>
    ),
  },
];

export function ManyClocks() {
  const guide = useGuide("rope-speeds", STEPS);
  const { report } = guide;
  const [hd, setHd] = useUrlState("hd", "8" as (typeof HEAD_DIMS)[number], parseChoice(HEAD_DIMS));
  const [logTheta, setLogTheta] = useUrlState("lt", 4, parseNum(1, 5));
  const [pos, setPos] = useUrlState("pos", 0, parseNum(0, 300));
  const [playing, setPlaying] = useState(false);
  const [absolute, setAbsolute] = useUrlState("abs", false, parseBool, serBool);
  const [only, setOnly] = useUrlState("only", "all", (s) => s);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const headDim = Number(hd);
  const theta = Math.pow(10, logTheta);
  const speeds = useMemo(() => ropeSpeeds(headDim, theta), [headDim, theta]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setPos((p) => (p >= 300 ? 0 : p + 1)), 110);
    return () => clearInterval(id);
  }, [playing, setPos]);

  useEffect(() => {
    if (pos === 0) return;
    const turns0 = Math.floor((pos * speeds[0]) / (2 * Math.PI));
    const last = speeds[speeds.length - 1];
    report({ type: "pos", pos, turns0, deg3: `${((pos * last * 180) / Math.PI).toFixed(1)}°` });
  }, [pos, speeds, report]);

  // one fixed random query and key (as in NB4: torch.manual_seed(0); q, k = randn, randn)
  const { q, k } = useMemo(() => {
    const v = normals(2 * headDim, 1000 + headDim);
    return { q: v.slice(0, headDim), k: v.slice(headDim) };
  }, [headDim]);

  const pairChoices = useMemo(() => {
    const last = headDim / 2 - 1;
    return [
      { value: "all", label: "all pairs" },
      { value: "0", label: "pair 0" },
      { value: "1", label: "pair 1" },
      { value: String(last), label: `pair ${last} (last)` },
    ];
  }, [headDim]);
  const onlyPair = only === "all" || Number(only) >= headDim / 2 ? null : Number(only);

  const scoreFn = (m: number, d: number) => {
    const n = m - d;
    if (absolute) return dot(add(q, sinusoidalPosition(m, headDim, 1)), add(k, sinusoidalPosition(n, headDim, 1)));
    if (onlyPair !== null) return pairScore(q, k, m, n, onlyPair, theta);
    return ropeScore(q, k, m, n, theta);
  };

  const series: Series[] = QUERY_POSITIONS.map((m, i) => ({
    id: String(m),
    label: `query at position ${m}`,
    ...STYLES[i],
    points: Array.from({ length: 41 }, (_, d) => ({ x: d, y: scoreFn(m, d) })),
  }));

  const onHover = (x: number | null) => {
    setHoverX(x);
    if (x === null) return;
    const vals = QUERY_POSITIONS.map((m) => scoreFn(m, x));
    const same = Math.max(...vals) - Math.min(...vals) < 1e-9;
    if (same && !absolute) report({ type: "hover", d: x, v: vals[0].toFixed(2) });
  };

  const cols = headDim <= 8 ? 4 : 8;
  const advanced = guide.complete || guide.free;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        {advanced && (
          <div className="mb-4 grid gap-4 border-b border-line pb-4 sm:grid-cols-2">
            <Segmented
              label="head_dim (numbers per head vector)"
              value={hd}
              onChange={(v) => {
                setHd(v);
                setOnly("all");
              }}
              options={HEAD_DIMS.map((d) => ({ value: d, label: d }))}
            />
            <Slider
              label="θ (rope_theta)"
              value={logTheta}
              min={1}
              max={5}
              step={0.1}
              onChange={setLogTheta}
              format={(v) => Math.round(Math.pow(10, v)).toLocaleString("en")}
              hint="StoryBox uses 10,000. Larger θ = slower last pairs."
            />
          </div>
        )}
        <GuideTarget guide={guide} id="play" block className="p-1">
          <div className="flex items-end gap-3">
            <Slider label="position in the text" value={pos} min={0} max={300} onChange={setPos} className="flex-1" />
            <Button onClick={() => setPlaying(!playing)} variant={playing ? "default" : "primary"}>
              {playing ? "❚❚ Pause" : "▶ Play"}
            </Button>
          </div>
        </GuideTarget>

        <div className="mt-4 grid gap-x-2 gap-y-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {speeds.map((s, i) => (
            <Clock key={i} i={i} angle={pos * s} speed={s} r={headDim <= 8 ? 38 : headDim <= 16 ? 26 : 17} />
          ))}
        </div>
        <ReadKey
          items={[
            { sym: <span aria-hidden>🕐</span>, label: "each clock is one pair of the head vector" },
            { sym: <span className="font-mono text-[11px]">↻</span>, label: "its hand has turned position × speed" },
            { sym: <span className="font-mono text-[11px]">×n</span>, label: "full turns so far" },
          ]}
        />

        <GuideTarget guide={guide} id="chart" block className="mt-6 border-t border-line pt-5">
          <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-3">
            <GuideTarget guide={guide} id="abs" className="px-1">
              <Toggle
                label="Add a position vector instead (no rotation)"
                checked={absolute}
                onChange={(v) => {
                  setAbsolute(v);
                  report({ type: "abs", on: v });
                }}
                color="var(--critical)"
              />
            </GuideTarget>
            {!absolute && (
              <GuideTarget guide={guide} id="only" className="p-1">
                <Segmented
                  size="sm"
                  value={onlyPair === null ? "all" : String(onlyPair)}
                  onChange={(v) => {
                    setOnly(v);
                    report({ type: "only", only: v, abs: absolute });
                  }}
                  options={pairChoices}
                />
              </GuideTarget>
            )}
          </div>
          <LineChart
            title={absolute ? "Score with an added position vector" : onlyPair !== null ? `What pair ${onlyPair} alone adds to the score` : "Score of one query and one key, with RoPE"}
            series={series}
            height={280}
            xLabel="distance between query and key (m − n)"
            yLabel="score"
            xDomain={[0, 40]}
            xFormat={(v) => String(Math.round(v))}
            yFormat={(v) => v.toFixed(1)}
            hoverX={hoverX}
            onHoverX={onHover}
            caption={
              absolute
                ? "Same query and key, same distance, but different scores: the score now depends on where the two words stand."
                : "The same query and key at the same distance, wherever they stand in the text (the plot of NB4, Section 1.3)."
            }
          />
        </GuideTarget>
      </div>
    </GuidedLayout>
  );
}

function Clock({ i, angle, speed, r }: { i: number; angle: number; speed: number; r: number }) {
  const small = r < 20;
  const size = 2 * r + 6;
  const c = size / 2;
  const turns = Math.floor(angle / (2 * Math.PI));
  const x = c + r * 0.86 * Math.cos(angle);
  const y = c - r * 0.86 * Math.sin(angle);
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} aria-label={`pair ${i}: turned ${angle.toFixed(2)} radians`}>
        <circle cx={c} cy={c} r={r} fill="var(--surface-2)" stroke="var(--axis)" strokeWidth={1} />
        <line x1={c} y1={c} x2={c + r} y2={c} stroke="var(--grid)" strokeWidth={1} />
        <line x1={c} y1={c} x2={x} y2={y} stroke="var(--ink)" strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={c} cy={c} r={2.2} fill="var(--ink)" />
      </svg>
      <div className={`font-mono tabular-nums text-ink-2 ${small ? "text-[10px]" : "text-[12px]"}`}>pair {i}</div>
      {!small && (
        <div className="text-center font-mono text-[11px] tabular-nums text-ink-3">
          {speed >= 0.01 ? speed.toFixed(3) : speed.toExponential(0)} rad/pos
          {turns > 0 ? ` · ×${turns}` : ""}
        </div>
      )}
    </div>
  );
}
