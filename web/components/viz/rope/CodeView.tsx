"use client";

import { scaleLinear } from "d3-scale";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { CodeStrip } from "@/components/ui/CodeStrip";
import { Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type GuideEvent, type Step } from "@/components/ui/Guide";
import { Tooltip } from "@/components/viz/LineChart";
import { normals } from "@/lib/math/random";
import { applyRope, ropeCosSin, ropeSpeeds, rotateHalf } from "@/lib/math/rope";
import { parseNum, useUrlState } from "@/lib/state/useUrlState";
import { useCssVars } from "@/lib/theme";
import { useWidth } from "@/lib/useSize";

/**
 * Scene 5: from the picture to the code. The table `cos` of rope_cos_sin (head_dim 8, 64 positions: the plot of
 * NB4 cell 7), and one vector going through apply_rope in the "rotate half" layout: pair i = dims i and i + d/2.
 */

const D = 8;
const H = D / 2;
const N = 64;
const X = normals(D, 77).map((v) => Math.round(v * 100) / 100);

const STEPS: Step[] = [
  {
    id: "arc",
    do: (
      <>
        Point at the arc labelled <b>pair 1</b> above the number table (or tap it). Which two columns light up?
      </>
    ),
    target: "arcs",
    check: (e) => e.type === "pair" && e.pair === 1,
    observe: () => <>Pair 1 is made of dimension 1 and dimension 5: one number from each half of the vector, not two neighbours.</>,
  },
  {
    id: "m",
    do: (
      <>
        Drag the <b>position m</b> slider slowly and watch the black frame in the coloured table.
      </>
    ),
    target: "m",
    check: (_e, since) => {
      const ms = since.filter((x) => x.type === "m").map((x) => x.m as number);
      return ms.length > 1 && Math.max(...ms) - Math.min(...ms) >= 10;
    },
    observe: () => (
      <>
        The frame marks column m. The top rows (fast pairs) change colour from column to column; the bottom rows (slow pairs) stay almost the same.
        Rows 4–7 repeat rows 0–3: every angle is stored twice, once for each half.
      </>
    ),
  },
  {
    id: "col",
    do: <>Point at any column of the number table to see that pair worked out below.</>,
    target: "table",
    check: (e) => e.type === "col",
    observe: (e: GuideEvent) => (
      <>
        For pair {String(e.pair)}: rotated[{String(e.pair)}] = a·cos − b·sin and rotated[{Number(e.pair) + H}] = b·cos + a·sin. That is the turn of one pair
        from scene 2, done for all pairs at once by <code className="font-mono text-[0.9em]">x * cos + rotate_half(x) * sin</code>.
      </>
    ),
  },
];

export function CodeView() {
  const guide = useGuide("rope-code", STEPS);
  const [m, setMState] = useUrlState("cm", 5, parseNum(0, N - 1));
  const [hoverPair, setHoverPairState] = useState<number | null>(null);
  const setM = (v: number) => {
    setMState(v);
    guide.report({ type: "m", m: v });
  };
  const fromArc = (p: number | null) => {
    setHoverPairState(p);
    if (p !== null) guide.report({ type: "pair", pair: p });
  };
  const setHoverPair = (p: number | null) => {
    setHoverPairState(p);
    if (p !== null) guide.report({ type: "col", pair: p });
  };
  const { cos, sin } = useMemo(() => ropeCosSin(D, N), []);
  const speeds = useMemo(() => ropeSpeeds(D), []);
  const rh = rotateHalf(X);
  const wrapRef = useRef<HTMLDivElement>(null);
  const thRefs = useRef<(HTMLTableCellElement | null)[]>([]);
  const [centers, setCenters] = useState<number[]>([]);
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      const base = wrap.getBoundingClientRect().left;
      setCenters(thRefs.current.map((th) => (th ? th.getBoundingClientRect().left - base + th.offsetWidth / 2 : 0)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  const out = applyRope(X, cos[m], sin[m]);

  return (
    <GuidedLayout guide={guide}>
    <div className="rounded-2xl border border-line bg-surface p-5">
      <GuideTarget guide={guide} id="m" block className="mb-4 max-w-md p-1">
        <Slider label="position m" value={m} min={0} max={N - 1} onChange={setM} />
      </GuideTarget>
      <CosHeatmap cos={cos} speeds={speeds} m={m} onPick={setM} hoverPair={hoverPair} />
      <ReadKey
        items={[
          { sym: Sym.box("var(--div-pos)"), label: "cos = +1 (no turn, or a full turn)" },
          { sym: Sym.box("var(--div-mid)", "var(--axis)"), label: "cos = 0 (a quarter turn)" },
          { sym: Sym.box("var(--div-neg)"), label: "cos = −1 (half a turn)" },
          { sym: Sym.box("transparent", "var(--ink)"), label: "the position m you selected" },
        ]}
      />

      <div className="mt-7">
        <div className="mb-2 text-[15px] font-semibold text-ink">One vector through apply_rope, at position {m}</div>
        <div className="overflow-x-auto">
         <div ref={wrapRef} className="relative min-w-[640px]">
          <GuideTarget guide={guide} id="arcs" block>
            <PairArcs hoverPair={hoverPair} setHoverPair={fromArc} centers={centers} />
          </GuideTarget>
          <GuideTarget guide={guide} id="table" block>
          <table className="w-full border-separate border-spacing-[3px] font-mono text-[13px] tabular-nums">
            <thead>
              <tr>
                <th className="w-[150px]" />
                {Array.from({ length: D }, (_, j) => (
                  <th
                    key={j}
                    ref={(el) => {
                      thRefs.current[j] = el;
                    }}
                    className="pb-1 text-center text-[11.5px] font-normal text-ink-3"
                    onMouseEnter={() => setHoverPair(j % H)}
                    onMouseLeave={() => setHoverPair(null)}
                  >
                    dim {j}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row label="x" values={X} hoverPair={hoverPair} setHoverPair={setHoverPair} emphasis />
              <Row label="rotate_half(x)" values={rh} hoverPair={hoverPair} setHoverPair={setHoverPair} note="[−x2, x1]" />
              <Row label={`cos[${m}]`} values={cos[m]} hoverPair={hoverPair} setHoverPair={setHoverPair} />
              <Row label={`sin[${m}]`} values={sin[m]} hoverPair={hoverPair} setHoverPair={setHoverPair} />
              <Row label="rotated" values={out} hoverPair={hoverPair} setHoverPair={setHoverPair} emphasis result />
            </tbody>
          </table>
          </GuideTarget>
         </div>
        </div>
        <p className="mt-2 text-[13px] text-ink-3">
          Hover a column: the two dimensions of one pair light up. Each half of a row lists the same angles, so cos[{m}] and sin[{m}] repeat after dim 3.
        </p>
      </div>

      <div className="mt-5">
        <CodeStrip source="storybox/model.py · rotate_half, apply_rope" code={`def rotate_half(x):\n    x1, x2 = x.chunk(2, dim=-1)\n    return torch.cat([-x2, x1], dim=-1)\n\nrotated = x * cos + rotate_half(x) * sin`}>
          <div className="font-mono text-[13px] tabular-nums text-ink-2">
            {hoverPair === null ? (
              <>Hover a column to see one pair worked out.</>
            ) : (
              <>
                pair {hoverPair}: a = x[{hoverPair}] = {X[hoverPair].toFixed(2)}, b = x[{hoverPair + H}] = {X[hoverPair + H].toFixed(2)}, angle = {m}·{speeds[hoverPair].toPrecision(3)} ={" "}
                {(m * speeds[hoverPair]).toFixed(3)}
                <br />
                rotated[{hoverPair}] = a·cos − b·sin = {out[hoverPair].toFixed(3)} &nbsp; rotated[{hoverPair + H}] = b·cos + a·sin = {out[hoverPair + H].toFixed(3)}
              </>
            )}
          </div>
        </CodeStrip>
      </div>
    </div>
    </GuidedLayout>
  );
}

function Row({
  label,
  values,
  hoverPair,
  setHoverPair,
  note,
  emphasis,
  result,
}: {
  label: string;
  values: number[];
  hoverPair: number | null;
  setHoverPair: (p: number | null) => void;
  note?: string;
  emphasis?: boolean;
  result?: boolean;
}) {
  return (
    <tr>
      <th className="pr-2 text-left align-middle text-[13px] font-normal text-ink-2">
        <span className={emphasis ? "font-semibold text-ink" : ""}>{label}</span>
        {note && <span className="ml-1.5 text-[11.5px] text-ink-3">{note}</span>}
      </th>
      {values.map((v, j) => {
        const lit = hoverPair !== null && j % H === hoverPair;
        return (
          <td
            key={j}
            onMouseEnter={() => setHoverPair(j % H)}
            onMouseLeave={() => setHoverPair(null)}
            className="rounded-md px-1 py-1.5 text-center transition-colors"
            style={{
              background: lit ? "var(--q-soft)" : j < H ? "var(--surface-2)" : "color-mix(in srgb, var(--surface-2) 55%, var(--surface))",
              outline: lit ? "1.5px solid var(--q)" : undefined,
              color: "var(--ink)",
              fontWeight: result ? 600 : 400,
            }}
          >
            {v.toFixed(2)}
          </td>
        );
      })}
    </tr>
  );
}

/** Arcs above the table: dim i is paired with dim i + d/2. The column centres are measured from the table. */
function PairArcs({
  hoverPair,
  setHoverPair,
  centers,
}: {
  hoverPair: number | null;
  setHoverPair: (p: number | null) => void;
  centers: number[];
}) {
  if (centers.length < D) return <div style={{ height: 78 }} />;
  const base = 70;
  return (
    <svg width="100%" height={78} aria-hidden className="block overflow-visible">
      {Array.from({ length: H }, (_, i) => {
        const x0 = centers[i];
        const x1 = centers[i + H];
        const lit = hoverPair === i;
        const top = 4 + i * 11;
        const apexY = 0.25 * base + 0.75 * top; // y of a cubic Bezier at t = 1/2
        return (
          <g key={i} onMouseEnter={() => setHoverPair(i)} onMouseLeave={() => setHoverPair(null)} onClick={() => setHoverPair(i)} style={{ cursor: "pointer" }}>
            <path d={`M${x0},${base} C${x0},${top} ${x1},${top} ${x1},${base}`} fill="none" stroke={lit ? "var(--q)" : "var(--axis)"} strokeWidth={lit ? 2.6 : 1.4} />
            <circle cx={x0} cy={base} r={3} fill={lit ? "var(--q)" : "var(--axis)"} />
            <circle cx={x1} cy={base} r={3} fill={lit ? "var(--q)" : "var(--axis)"} />
            <text x={(x0 + x1) / 2} y={apexY - 3} textAnchor="middle" fontSize={11.5} fontWeight={lit ? 600 : 400} fill={lit ? "var(--q)" : "var(--ink-3)"}>
              pair {i}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
function CosHeatmap({
  cos,
  speeds,
  m,
  onPick,
  hoverPair,
}: {
  cos: number[][];
  speeds: number[];
  m: number;
  onPick: (m: number) => void;
  hoverPair: number | null;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ m: number; j: number } | null>(null);
  const colors = useCssVars(["--div-neg", "--div-mid", "--div-pos"] as const);
  const color = scaleLinear<string>().domain([-1, 0, 1]).range([colors["--div-neg"], colors["--div-mid"], colors["--div-pos"]]);
  const left = 92;
  const right = 72;
  const rowH = 22;
  const cw = Math.max(4, (width - left - right) / N);
  const h = D * rowH + 38;

  return (
    <div ref={ref} className="relative">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <div className="text-[15px] font-semibold text-ink">The table cos of rope_cos_sin(head_dim=8, max_len=64)</div>
      </div>
      <svg width={width} height={h} role="img" aria-label="cosine of the rotation angle, by dimension and position">
        <g transform="translate(0,8)">
        {cos.map((row, mm) =>
          row.map((v, j) => (
            <rect
              key={`${mm}-${j}`}
              x={left + mm * cw}
              y={j * rowH}
              width={cw - (cw > 6 ? 1 : 0)}
              height={rowH - 2}
              fill={color(v)}
              opacity={hoverPair !== null && j % H !== hoverPair ? 0.35 : 1}
              onMouseEnter={() => setHover({ m: mm, j })}
              onMouseLeave={() => setHover(null)}
              onClick={() => onPick(mm)}
            />
          )),
        )}
        <rect x={left + m * cw - 1} y={-1} width={cw + 1} height={D * rowH} fill="none" stroke="var(--ink)" strokeWidth={1.5} pointerEvents="none" />
        {Array.from({ length: D }, (_, j) => (
          <text key={j} x={left - 8} y={j * rowH + rowH / 2} dy="0.3em" textAnchor="end" fontSize={11.5} fill="var(--ink-2)">
            dim {j} · pair {j % H}
          </text>
        ))}
        <line x1={left} x2={width - right} y1={H * rowH - 1} y2={H * rowH - 1} stroke="var(--surface)" strokeWidth={3} />
        {[0, 16, 32, 48, 63].map((t) => (
          <text key={t} x={left + t * cw + cw / 2} y={D * rowH + 16} textAnchor="middle" fontSize={11.5} fill="var(--ink-2)">
            {t}
          </text>
        ))}
        <text x={left + (N * cw) / 2} y={D * rowH + 29} textAnchor="middle" fontSize={11.5} fill="var(--ink-3)">
          position (click to select)
        </text>
        {/* diverging legend */}
        <defs>
          <linearGradient id="cosLegend" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={colors["--div-neg"]} />
            <stop offset="50%" stopColor={colors["--div-mid"]} />
            <stop offset="100%" stopColor={colors["--div-pos"]} />
          </linearGradient>
        </defs>
        <rect x={width - right + 18} y={0} width={10} height={D * rowH - 2} fill="url(#cosLegend)" rx={2} />
        {[
          [1, "+1"],
          [0, "0"],
          [-1, "−1"],
        ].map(([v, l]) => (
          <text key={l} x={width - right + 34} y={((1 - (v as number)) / 2) * (D * rowH - 2)} dy="0.35em" fontSize={11} fill="var(--ink-2)">
            {l}
          </text>
        ))}
        </g>
      </svg>
      {hover && (
        <Tooltip left={left + hover.m * cw + cw / 2} width={width} top={hover.j * rowH + 34}>
          <div className="font-medium text-ink">
            dim {hover.j} (pair {hover.j % H}), position {hover.m}
          </div>
          <div className="font-mono text-ink-2">
            angle = {hover.m} × {speeds[hover.j % H].toPrecision(3)} = {(hover.m * speeds[hover.j % H]).toFixed(3)} rad
          </div>
          <div className="font-mono text-ink">cos = {cos[hover.m][hover.j].toFixed(3)}</div>
        </Tooltip>
      )}
    </div>
  );
}
