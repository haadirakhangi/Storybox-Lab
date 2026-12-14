"use client";

import { useEffect, useRef, useState } from "react";
import { CodeStrip } from "@/components/ui/CodeStrip";
import { Button, Segmented, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type GuideEvent, type Step } from "@/components/ui/Guide";
import { ropeSpeeds, rotate2, wrapAngle } from "@/lib/math/rope";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";

/**
 * Scene 2: one coordinate pair of a query and a key, as two arrows in the plane. Position m turns the query pair by
 * m * speed, position n turns the key pair by n * speed. Moving both positions by the same amount turns both arrows
 * together: the angle between them, and therefore the score, stays the same.
 */

const SPEEDS = ropeSpeeds(8); // head_dim 8, theta 10000: 1, 0.1, 0.01, 0.001 rad per position
const R = 130; // px per unit length
const SIZE = 2 * R + 170; // room for the labels next to the arrow tips
const Q0: V2 = [0.88, 0.28];
const K0: V2 = [0.42, 0.78];

type V2 = [number, number];
const f = (v: number, d = 3) => (Math.abs(v) < 5e-4 ? (0).toFixed(d) : v.toFixed(d));
const deg = (rad: number) => `${((rad * 180) / Math.PI).toFixed(0)}°`;
const num = (v: unknown, d = 2) => (v as number).toFixed(d);

function scoreAt(m: number, n: number, speed: number, q = Q0, k = K0) {
  const qr = rotate2(q, m * speed);
  const kr = rotate2(k, n * speed);
  return qr[0] * kr[0] + qr[1] * kr[1];
}
const START_SCORE = scoreAt(5, 2, SPEEDS[0]);

const settings = (since: GuideEvent[]) => since.filter((e) => e.type === "setting") as (GuideEvent & { m: number; n: number; score: number; pair: number })[];

const STEPS: Step[] = [
  {
    id: "m",
    do: (
      <>
        Drag the <b className="role-q">query position m</b> slider to about 15. Watch the blue arrow and the score.
      </>
    ),
    target: "m",
    reveals: ["m"],
    check: (e) => e.type === "setting" && (e.m as number) >= 12 && e.pair === 0,
    observe: (e) => (
      <>
        The blue arrow turned further. The angle between the two arrows changed, and so did the score: {num(START_SCORE)} at the start, {num(e.score)} now.
      </>
    ),
  },
  {
    id: "both",
    do: (
      <>
        Press <b>Move both +10</b>. Watch the angle and the score while both arrows turn.
      </>
    ),
    target: "both",
    reveals: ["both"],
    check: (e) => e.type === "both",
    observe: (e) => (
      <>
        Both arrows turned by the same amount. The angle between them stayed {String(e.angle)}, and the score stayed {num(e.score)}. Moving both
        words further into the text changes nothing.
      </>
    ),
  },
  {
    id: "same",
    do: (
      <>
        Use both sliders to set <b>m = 5, n = 2</b>, and then <b>m = 80, n = 77</b>. Both times the distance is 3. Compare the two scores in the table.
      </>
    ),
    target: "n",
    reveals: ["n", "table", "reset"],
    check: (_e, since) => {
      const d3 = settings(since).filter((s) => s.m - s.n === 3 && s.pair === 0);
      return d3.length >= 2 && Math.max(...d3.map((s) => s.m)) - Math.min(...d3.map((s) => s.m)) >= 40;
    },
    observe: (e) => {
      const d3 = settings((e.since as GuideEvent[]) ?? []).filter((s) => s.m - s.n === 3);
      const lo = d3.reduce((a, b) => (a.m < b.m ? a : b), d3[0]);
      const hi = d3.reduce((a, b) => (a.m > b.m ? a : b), d3[0]);
      return (
        <>
          Distance 3 near the start (m = {lo?.m}) and far into the text (m = {hi?.m}): the score is {num(lo?.score)} both times. Only the distance m − n
          counts.
        </>
      );
    },
  },
  {
    id: "slow",
    do: (
      <>
        Choose <b>pair 3</b>, the slowest one, and drag m from one end of the slider to the other.
      </>
    ),
    target: "pair",
    reveals: ["pair"],
    check: (_e, since) => {
      const p3 = settings(since).filter((s) => s.pair === 3);
      return p3.length >= 2 && Math.max(...p3.map((s) => s.m)) - Math.min(...p3.map((s) => s.m)) >= 50;
    },
    observe: () => (
      <>
        Pair 3 turns only 0.001 radians per position: over 100 positions, about 6°. On its own it hardly notices any distance. What could such a slow
        pair be good for? The next scene answers that.
      </>
    ),
  },
];

export function PairClock() {
  const guide = useGuide("rope-clock", STEPS);
  const [m, setM] = useUrlState("m", 5, parseNum(0, 100));
  const [n, setN] = useUrlState("n", 2, parseNum(0, 100));
  const [pair, setPair] = useUrlState("pair", 0, parseNum(0, 3));
  const [q, setQ] = useState<V2>(Q0);
  const [k, setK] = useState<V2>(K0);
  const [shift, setShift] = useState(0); // animated common shift (0..10) while "move both" runs
  const [drag, setDrag] = useState<"q" | "k" | null>(null);
  const [history, setHistory] = useState<{ m: number; n: number; score: number }[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);

  const speed = SPEEDS[pair];
  const me = m + shift;
  const ne = n + shift;
  const qr = rotate2(q, me * speed);
  const kr = rotate2(k, ne * speed);
  const score = qr[0] * kr[0] + qr[1] * kr[1];
  const between = wrapAngle(Math.atan2(qr[1], qr[0]) - Math.atan2(kr[1], kr[0]));
  const maxScore = Math.hypot(...q) * Math.hypot(...k);
  const { report } = guide;

  // every setting the student settles on: the table (same distance, same score) and the guided steps
  useEffect(() => {
    if (shift !== 0) return;
    const t = setTimeout(() => {
      setHistory((h) => {
        const last = h[h.length - 1];
        if (last && last.m === m && last.n === n && Math.abs(last.score - score) < 1e-9) return h;
        return [...h, { m, n, score }].slice(-6);
      });
      report({ type: "setting", m, n, score, pair });
    }, 300);
    return () => clearTimeout(t);
  }, [m, n, score, shift, pair, report]);

  const moveBoth = () => {
    if (m > 90 || n > 90) return;
    const t0 = performance.now();
    const dur = 1400;
    const step = (t: number) => {
      const u = Math.min(1, (t - t0) / dur);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      if (u < 1) {
        setShift(10 * e);
        requestAnimationFrame(step);
      } else {
        setShift(0);
        setM((v) => v + 10);
        setN((v) => v + 10);
        report({ type: "both", score, angle: deg(Math.abs(between)) });
      }
    };
    requestAnimationFrame(step);
  };

  const toPlane = (e: React.PointerEvent): V2 => {
    const r = svgRef.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * SIZE - SIZE / 2;
    const sy = -(((e.clientY - r.top) / r.height) * SIZE - SIZE / 2);
    let v: V2 = [sx / R, sy / R];
    const len = Math.hypot(...v);
    if (len > 1.05) v = [(v[0] / len) * 1.05, (v[1] / len) * 1.05];
    if (len < 0.2) v = [(v[0] / Math.max(len, 1e-6)) * 0.2, (v[1] / Math.max(len, 1e-6)) * 0.2];
    return v;
  };
  const canDrag = guide.complete || guide.free;
  const onMove = (e: React.PointerEvent) => {
    if (!drag || !canDrag) return;
    const p = toPlane(e);
    if (drag === "q") setQ(rotate2(p, -me * speed));
    else setK(rotate2(p, -ne * speed));
  };

  const P = (v: V2) => [SIZE / 2 + v[0] * R, SIZE / 2 - v[1] * R] as const;
  const totalQ = me * speed;
  const totalK = ne * speed;

  return (
    <GuidedLayout guide={guide}>
      <div className="@container rounded-2xl border border-line bg-surface p-5">
        <div className="grid gap-5 @[620px]:grid-cols-[auto_1fr]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            width={SIZE}
            height={SIZE}
            className="mx-auto max-w-full touch-none select-none"
            onPointerMove={onMove}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)}
            role="img"
            aria-label={`Query pair turned to position ${m}, key pair turned to position ${n}; score ${score.toFixed(3)}`}
          >
            <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--grid)" strokeWidth={1.5} />
            <line x1={SIZE / 2 - R - 12} x2={SIZE / 2 + R + 12} y1={SIZE / 2} y2={SIZE / 2} stroke="var(--grid)" />
            <line y1={SIZE / 2 - R - 12} y2={SIZE / 2 + R + 12} x1={SIZE / 2} x2={SIZE / 2} stroke="var(--grid)" />

            {/* the unrotated vectors (position 0), faint */}
            <Arrow from={P([0, 0])} to={P(q)} color="var(--q)" opacity={0.25} dashed />
            <Arrow from={P([0, 0])} to={P(k)} color="var(--k)" opacity={0.25} dashed />

            {/* how far each has turned */}
            <Arc r={R * 0.32} a0={Math.atan2(q[1], q[0])} da={totalQ} color="var(--q)" />
            <Arc r={R * 0.44} a0={Math.atan2(k[1], k[0])} da={totalK} color="var(--k)" />

            {/* the angle between them, which decides the score */}
            <Wedge r={R * 0.2} a1={Math.atan2(kr[1], kr[0])} a2={Math.atan2(qr[1], qr[0])} />

            <Arrow from={P([0, 0])} to={P(kr)} color="var(--k)" width={3.5} />
            <Arrow from={P([0, 0])} to={P(qr)} color="var(--q)" width={3.5} />
            <Handle at={P(qr)} color="var(--q)" label={`query at ${Math.round(me)}`} onDown={() => setDrag("q")} />
            <Handle at={P(kr)} color="var(--k)" label={`key at ${Math.round(ne)}`} onDown={() => setDrag("k")} />
            <circle cx={SIZE / 2} cy={SIZE / 2} r={3} fill="var(--ink)" />
          </svg>

          <div className="flex min-w-0 flex-col gap-4">
            <GuideTarget guide={guide} id="pair" block className="p-1">
              <Segmented
                label="Which pair"
                value={pair}
                onChange={setPair}
                size="sm"
                options={SPEEDS.map((s, i) => ({ value: i, label: `pair ${i}`, title: `turns ${s} radians per position` }))}
              />
              <div className="mt-1 text-[13px] text-ink-3">
                pair {pair} turns {SPEEDS[pair]} radians per position{pair === 0 ? " (the fastest)" : pair === 3 ? " (the slowest)" : ""}
              </div>
            </GuideTarget>
            <GuideTarget guide={guide} id="m" block className="p-1">
              <Slider label={<span className="role-q">query position m</span>} value={m} min={0} max={100} onChange={setM} color="var(--q)" />
            </GuideTarget>
            <GuideTarget guide={guide} id="n" block className="p-1">
              <Slider label={<span className="role-k">key position n</span>} value={n} min={0} max={100} onChange={setN} color="var(--k)" />
            </GuideTarget>
            <div className="flex flex-wrap gap-2">
              <GuideTarget guide={guide} id="both">
                <Button variant="primary" onClick={moveBoth} disabled={shift !== 0 || m > 90 || n > 90}>
                  Move both +10
                </Button>
              </GuideTarget>
              <GuideTarget guide={guide} id="reset">
                <Button
                  onClick={() => {
                    setM(5);
                    setN(2);
                    setPair(0);
                    setQ(Q0);
                    setK(K0);
                    setHistory([]);
                  }}
                >
                  Reset
                </Button>
              </GuideTarget>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Readout label="distance m − n" value={String(Math.round(me - ne))} />
              <Readout label="angle between" value={deg(Math.abs(between))} />
              <Readout label="score" value={score.toFixed(2)} strong />
            </div>
            <ScoreBar score={score} max={maxScore} />
            <GuideTarget guide={guide} id="table" block>
              {history.length > 0 && (
                <div className="text-[13px] text-ink-2">
                  <div className="mb-1 text-ink-3">Your last settings</div>
                  <table className="w-full font-mono text-[12.5px] tabular-nums">
                    <thead>
                      <tr className="text-left text-ink-3">
                        <th className="font-normal">m</th>
                        <th className="font-normal">n</th>
                        <th className="font-normal">distance</th>
                        <th className="text-right font-normal">score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((h, i) => (
                        <tr key={i} className="border-t border-line">
                          <td className="py-0.5">{h.m}</td>
                          <td>{h.n}</td>
                          <td>{h.m - h.n}</td>
                          <td className="text-right text-ink">{h.score.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </GuideTarget>
            {canDrag && <p className="text-[12.5px] text-ink-3">Free play: you can also drag the arrow tips to change the two vectors.</p>}
          </div>
        </div>

        <ReadKey
          items={[
            { sym: Sym.arrow("var(--q)"), label: "query pair, turned to position m" },
            { sym: Sym.arrow("var(--k)"), label: "key pair, turned to position n" },
            { sym: Sym.arrow("var(--ink-3)", true), label: "the same pairs before turning" },
            { sym: Sym.arc("var(--ink-2)"), label: "how far each has turned" },
            { sym: Sym.wedge(), label: "the angle between them: it decides the score" },
          ]}
        />

        <details className="mt-4 rounded-xl border border-line">
          <summary className="sb-focus cursor-pointer rounded-xl px-4 py-2.5 text-[14px] font-medium text-ink">In the code: apply_rope, for this one pair</summary>
          <div className="p-3">
            <CodeStrip source="storybox/model.py · apply_rope" code={`rotated = x * cos + rotate_half(x) * sin\n# pair (a, b) = (x_i, x_(i+d/2)) -> (a cos - b sin, b cos + a sin)`}>
              <div className="grid gap-1 font-mono text-[13px] tabular-nums text-ink-2 sm:grid-cols-2">
                <div>
                  <span className="role-q">q</span>: (a, b) = ({f(q[0])}, {f(q[1])}), angle = {Math.round(me)}·{speed} = {f(totalQ, 2)} rad
                  <br />→ ({f(qr[0])}, {f(qr[1])})
                </div>
                <div>
                  <span className="role-k">k</span>: (a, b) = ({f(k[0])}, {f(k[1])}), angle = {Math.round(ne)}·{speed} = {f(totalK, 2)} rad
                  <br />→ ({f(kr[0])}, {f(kr[1])})
                </div>
              </div>
            </CodeStrip>
          </div>
        </details>
      </div>
    </GuidedLayout>
  );
}

function Readout({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-line bg-surface-2 px-3 py-2">
      <div className="text-[12px] text-ink-3">{label}</div>
      <div className={`font-mono tabular-nums ${strong ? "text-[20px] font-semibold text-ink" : "text-[17px] text-ink"}`}>{value}</div>
    </div>
  );
}

function ScoreBar({ score, max }: { score: number; max: number }) {
  const pct = (score / max) * 50;
  return (
    <div aria-hidden>
      <div className="relative h-3 rounded-full bg-surface-2">
        <div className="absolute top-0 left-1/2 h-3 w-px bg-axis" />
        <div
          className="absolute top-0 h-3 rounded-full"
          style={{
            left: pct >= 0 ? "50%" : `${50 + pct}%`,
            width: `${Math.abs(pct)}%`,
            background: "var(--ink-2)",
          }}
        />
      </div>
      <div className="mt-0.5 flex justify-between text-[11.5px] text-ink-3">
        <span>−|q||k| (opposite)</span>
        <span>0 (perpendicular)</span>
        <span>+|q||k| (aligned)</span>
      </div>
    </div>
  );
}

function Arrow({
  from,
  to,
  color,
  width = 2,
  opacity = 1,
  dashed,
}: {
  from: readonly [number, number];
  to: readonly [number, number];
  color: string;
  width?: number;
  opacity?: number;
  dashed?: boolean;
}) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const h = 11;
  const p1 = [x2 - h * Math.cos(a - 0.4), y2 - h * Math.sin(a - 0.4)];
  const p2 = [x2 - h * Math.cos(a + 0.4), y2 - h * Math.sin(a + 0.4)];
  return (
    <g opacity={opacity}>
      <line x1={x1} y1={y1} x2={x2 - 6 * Math.cos(a)} y2={y2 - 6 * Math.sin(a)} stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? "5 5" : undefined} />
      <polygon points={`${x2},${y2} ${p1[0]},${p1[1]} ${p2[0]},${p2[1]}`} fill={color} />
    </g>
  );
}

function Handle({ at, color, label, onDown }: { at: readonly [number, number]; color: string; label: string; onDown: () => void }) {
  const [x, y] = at;
  const right = x > SIZE / 2;
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={16}
        fill="transparent"
        className="cursor-grab"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          onDown();
        }}
      />
      <text x={x + (right ? 12 : -12)} y={y - 12} fontSize={13} fontWeight={600} textAnchor={right ? "start" : "end"} fill={color}>
        {label}
      </text>
    </g>
  );
}

/** An arc from angle a0 over da radians (math orientation); more than one turn is noted in text. */
function Arc({ r, a0, da, color }: { r: number; a0: number; da: number; color: string }) {
  const turns = Math.floor(Math.abs(da) / (2 * Math.PI));
  const rest = da - Math.sign(da) * turns * 2 * Math.PI;
  const c = SIZE / 2;
  const pt = (a: number) => [c + r * Math.cos(a), c - r * Math.sin(a)];
  const [x0, y0] = pt(a0);
  const [x1, y1] = pt(a0 + rest);
  const large = Math.abs(rest) > Math.PI ? 1 : 0;
  const sweep = rest > 0 ? 0 : 1;
  const mid = pt(a0 + rest / 2);
  return (
    <g>
      {Math.abs(rest) > 1e-3 && (
        <path d={`M${x0},${y0} A${r},${r} 0 ${large} ${sweep} ${x1},${y1}`} fill="none" stroke={color} strokeWidth={1.5} opacity={0.7} />
      )}
      {turns > 0 && (
        <text x={mid[0]} y={mid[1]} fontSize={11} fill={color} textAnchor="middle" dy={-4}>
          +{turns} turn{turns > 1 ? "s" : ""}
        </text>
      )}
    </g>
  );
}

function Wedge({ r, a1, a2 }: { r: number; a1: number; a2: number }) {
  const c = SIZE / 2;
  const d = wrapAngle(a2 - a1);
  const pt = (a: number) => [c + r * Math.cos(a), c - r * Math.sin(a)];
  const [x0, y0] = pt(a1);
  const [x1, y1] = pt(a1 + d);
  const sweep = d > 0 ? 0 : 1;
  return <path d={`M${c},${c} L${x0},${y0} A${r},${r} 0 0 ${sweep} ${x1},${y1} Z`} fill="var(--ink)" opacity={0.08} />;
}
