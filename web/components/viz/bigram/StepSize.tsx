"use client";

import { Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { gdTrajectory } from "@/lib/math/bigram";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";
import { InTheCode, Mini } from "./shared";

/**
 * Scene 1 of the gradient-descent page (Section 5.2): gradient descent on f(w) = (w − 3)² + 1 from w = −2. Each step
 * multiplies the distance to the minimum by (1 − 2η): it creeps, lands, oscillates or diverges.
 */

const s = (v: unknown) => String(v);
const f = (w: number) => (w - 3) ** 2 + 1;
const at = (lr: number, t: number) => Math.abs(lr - t) < 0.006;

function regime(lr: number) {
  if (lr <= 0) return "does not move";
  if (lr < 0.5) return "creeps towards the minimum from one side";
  if (Math.abs(lr - 0.5) < 1e-9) return "lands on the minimum in one step";
  if (lr < 1) return "jumps across the minimum, back and forth, and still gets closer";
  if (Math.abs(lr - 1) < 1e-9) return "jumps between −2 and 8 for ever";
  return "jumps across and further away every time: it diverges";
}

const STEPS: Step[] = [
  {
    id: "small",
    do: (
      <>
        Set the <b>learning rate η</b> to <b>0.1</b>.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "lr" && at(e.lr as number, 0.1),
    observe: (e) => (
      <>
        Each step keeps {s(e.factor)} of the distance to the minimum. After 30 steps w = {s(e.w30)}: close to 3, from one side.
      </>
    ),
  },
  {
    id: "half",
    do: (
      <>
        Now <b>η = 0.5</b>.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "lr" && at(e.lr as number, 0.5),
    observe: () => (
      <>
        One step, and w = 3 exactly: the slope at w = −2 is −10, and 0.5 × 10 = 5 is exactly the distance to the minimum. For this parabola η = 0.5 is the perfect
        step. For the loss of a network nobody knows that value.
      </>
    ),
  },
  {
    id: "osc",
    do: (
      <>
        Now <b>η = 0.9</b>.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "lr" && at(e.lr as number, 0.9),
    observe: (e) => (
      <>
        The factor is {s(e.factor)}: every step overshoots to the other side, but by less each time. It still converges, in a zigzag.
      </>
    ),
  },
  {
    id: "div",
    do: (
      <>
        Now <b>η = 1.1</b>.
      </>
    ),
    target: "lr",
    check: (e) => e.type === "lr" && at(e.lr as number, 1.1),
    observe: (e) => (
      <>
        The factor is {s(e.factor)}: each jump lands 20% further away. After 30 steps w = {s(e.w30)}. In a network this is the loss that suddenly shoots up, or
        becomes NaN.
      </>
    ),
  },
];

export function StepSize() {
  const guide = useGuide("gd-lr", STEPS);
  const [lr, setLr] = useUrlState("g1", 0.3, parseNum(0, 1.2));
  const traj = gdTrajectory(lr);
  const factor = 1 - 2 * lr;
  const show = traj.slice(0, 9);

  // the parabola
  const W = 360;
  const H = 240;
  const wx = (w: number) => ((w + 7) / 20) * W;
  const fy = (v: number) => H - 14 - ((v - 0) / 105) * (H - 28);
  const curve = Array.from({ length: 101 }, (_, i) => -7 + (i * 20) / 100)
    .map((w, i) => `${i ? "L" : "M"}${wx(w).toFixed(1)},${fy(f(w)).toFixed(1)}`)
    .join("");
  const inView = (w: number) => w >= -7 && w <= 13 && f(w) <= 105;

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <GuideTarget guide={guide} id="lr" block className="p-1">
          <Slider
            label="learning rate η"
            value={lr}
            min={0}
            max={1.2}
            step={0.01}
            format={(v) => v.toFixed(2)}
            onChange={(v) => {
              setLr(v);
              const t = gdTrajectory(v);
              guide.report({ type: "lr", lr: v, factor: (1 - 2 * v).toFixed(2), w30: Math.abs(t[30]) > 1e4 ? t[30].toExponential(1) : t[30].toFixed(3) });
            }}
          />
        </GuideTarget>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Mini label="each step multiplies the distance to 3 by" value={`1 − 2η = ${factor.toFixed(2)}`} tone={Math.abs(factor) > 1 ? "bad" : undefined} />
          <Mini label="w after 30 steps" value={Math.abs(traj[30]) > 1e4 ? traj[30].toExponential(1) : traj[30].toFixed(3)} sub="the minimum is at w = 3" />
          <Mini label="what w does" value={<span className="text-[14px] font-medium">{regime(lr)}</span>} />
        </div>
        <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <figure className="min-w-0">
            <figcaption className="mb-1 text-[13px] text-ink-2">f(w) = (w − 3)² + 1 and the first 8 steps</figcaption>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[420px]" role="img" aria-label="the parabola and the steps of gradient descent">
              <line x1={0} x2={W} y1={fy(0)} y2={fy(0)} stroke="var(--grid)" />
              <line x1={wx(3)} x2={wx(3)} y1={fy(0)} y2={10} stroke="var(--grid)" strokeDasharray="3 3" />
              <path d={curve} fill="none" stroke="var(--axis)" strokeWidth={2} />
              {show.slice(1).map((w, i) => {
                const a = show[i];
                if (!inView(a) || !inView(w)) return null;
                return (
                  <line key={i} x1={wx(a)} y1={fy(f(a))} x2={wx(w)} y2={fy(f(w))} stroke="var(--k)" strokeWidth={1.8} opacity={1 - i * 0.08} markerEnd="url(#gd-arrow)" />
                );
              })}
              {show.map((w, i) =>
                inView(w) ? <circle key={i} cx={wx(w)} cy={fy(f(w))} r={i === 0 ? 5 : 3.5} fill={i === 0 ? "var(--q)" : "var(--k)"} /> : null,
              )}
              <defs>
                <marker id="gd-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="var(--k)" />
                </marker>
              </defs>
              {[-5, 0, 3, 5, 10].map((t) => (
                <text key={t} x={wx(t)} y={H - 1} textAnchor="middle" fontSize={11} fill="var(--ink-3)">
                  {t}
                </text>
              ))}
            </svg>
          </figure>
          <LineChart
            height={240}
            xDomain={[0, 30]}
            yDomain={[-10, 15]}
            xLabel="step"
            yLabel="w"
            xFormat={(v) => String(Math.round(v))}
            yFormat={(v) => String(Math.round(v))}
            hline={{ y: 3, label: "minimum, w = 3" }}
            series={[{ id: "w", label: `η = ${lr.toFixed(2)}`, color: "var(--k)", mode: "line+markers", points: traj.map((w, i) => ({ x: i, y: w >= -12 && w <= 17 ? w : null })) }]}
          />
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--q)"), label: "the start, w = −2" },
            { sym: Sym.arrow("var(--k)"), label: "one step: w ← w − η · f′(w), with f′(w) = 2(w − 3)" },
          ]}
        />
        <InTheCode
          title="a gradient with autograd"
          source="Notebook 1 · Section 5 (given code)"
          code={`w = torch.tensor(1.0, requires_grad=True)\nf = (w - 3) ** 2\nf.backward()\nprint("f =", f.item(), "| df/dw from autograd =", w.grad.item(), "| by hand 2 * (w - 3) =", 2 * (1 - 3))`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">f = 4.0 | df/dw from autograd = -4.0 | by hand 2 * (w - 3) = -4</div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}
