"use client";

import { Slider, Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { rotate2 } from "@/lib/math/rope";
import { parseBool, parseNum, serBool, useUrlState } from "@/lib/state/useUrlState";

/**
 * Scene 4: what the attention output would look like if the values were rotated too. The query attends (almost)
 * only to the word "dog"; the output is then (almost) the value vector of "dog". The same word at two positions:
 * without rotating v, both outputs are the same arrow; with rotating v, the output depends on where "dog" stands.
 */

const V: [number, number] = [0.82, 0.38]; // one pair of the value vector of "dog"
const SPEED = 1; // pair 0 (fastest)
const R = 92;
const SIZE = 2 * R + 28;
const N_A = 3;

const STEPS: Step[] = [
  {
    id: "move",
    do: (
      <>
        Move the slider <b>position of “dog” in text B</b>. Compare the two green arrows.
      </>
    ),
    target: "nb",
    reveals: ["nb"],
    check: (e) => e.type === "nb" && e.rv === false,
    observe: () => <>Text A and text B pass on exactly the same arrow. The information about “dog” is the same, wherever “dog” stands.</>,
  },
  {
    id: "rotate",
    do: (
      <>
        Switch on <b>Rotate the values as well</b>, then move the slider again.
      </>
    ),
    target: "rv",
    reveals: ["rv"],
    check: (e) => e.type === "nb" && e.rv === true,
    observe: (e) => (
      <>
        Now text B passes on a different arrow (it differs by {String(e.diff)}). The next layer would receive a different “dog” at every position, and
        the difference depends on where “dog” stands in the text, not on how far it is from the query.
      </>
    ),
  },
];

export function RotateValues() {
  const guide = useGuide("rope-values", STEPS);
  const [rotateV, setRotateV] = useUrlState("rv", false, parseBool, serBool);
  const [nB, setNB] = useUrlState("nb", 40, parseNum(4, 200));

  const outA = rotateV ? rotate2(V, N_A * SPEED) : V;
  const outB = rotateV ? rotate2(V, nB * SPEED) : V;
  const diffOf = (n: number) => {
    const a = rotateV ? rotate2(V, N_A * SPEED) : V;
    const b = rotateV ? rotate2(V, n * SPEED) : V;
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const diff = diffOf(nB);

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="mb-4 flex min-h-[56px] flex-wrap items-end gap-x-8 gap-y-3">
          <GuideTarget guide={guide} id="nb" className="w-64 p-1">
            <Slider
              label="position of “dog” in text B"
              value={nB}
              min={4}
              max={200}
              onChange={(v) => {
                setNB(v);
                guide.report({ type: "nb", rv: rotateV, diff: diffOf(v).toFixed(2) });
              }}
            />
          </GuideTarget>
          <GuideTarget guide={guide} id="rv" className="px-1">
            <Toggle label="Rotate the values as well" checked={rotateV} onChange={setRotateV} color="var(--critical)" />
          </GuideTarget>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Panel title={`Text A: “dog” at position ${N_A}`} sentence="The dog barked." out={outA} />
          <Panel title={`Text B: “dog” at position ${nB}`} sentence={`… (${nB - 1} words) … dog barked.`} out={outB} />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Stat label="attention weights" value="unchanged" sub="they only use queries and keys" />
          <Stat label="what A and B pass on" value={diff < 1e-9 ? "identical" : `differ by ${diff.toFixed(2)}`} sub="the output the next layer receives" alert={diff > 1e-9} />
          <Stat label="it depends on" value={rotateV ? "where “dog” stands" : "the word only"} sub={rotateV ? "position mixed into the content" : "position only steers where to look"} alert={rotateV} />
        </div>
        <ReadKey
          items={[
            { sym: Sym.arrow("var(--v)"), label: "what attention passes on (the output)" },
            { sym: Sym.arrow("var(--v)", true), label: "the value of “dog” itself" },
          ]}
        />
      </div>
    </GuidedLayout>
  );
}
function Panel({ title, sentence, out }: { title: string; sentence: string; out: [number, number] }) {
  const c = SIZE / 2;
  const x = c + out[0] * R;
  const y = c - out[1] * R;
  const a = Math.atan2(y - c, x - c);
  return (
    <div className="rounded-xl border border-line bg-surface-2 p-3">
      <div className="text-[14px] font-medium text-ink">{title}</div>
      <div className="mb-2 text-[13px] text-ink-3">{sentence}</div>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} className="mx-auto block max-w-full" role="img" aria-label={`output vector (${out[0].toFixed(2)}, ${out[1].toFixed(2)})`}>
        <circle cx={c} cy={c} r={R} fill="none" stroke="var(--grid)" strokeWidth={1.5} />
        <line x1={c - R - 8} x2={c + R + 8} y1={c} y2={c} stroke="var(--grid)" />
        <line y1={c - R - 8} y2={c + R + 8} x1={c} x2={c} stroke="var(--grid)" />
        {/* the value vector of "dog" itself, for reference */}
        <line x1={c} y1={c} x2={c + V[0] * R} y2={c - V[1] * R} stroke="var(--v)" strokeWidth={2} strokeDasharray="5 5" opacity={0.35} />
        <line x1={c} y1={c} x2={x - 6 * Math.cos(a)} y2={y - 6 * Math.sin(a)} stroke="var(--v)" strokeWidth={3.5} strokeLinecap="round" />
        <polygon
          points={`${x},${y} ${x - 11 * Math.cos(a - 0.4)},${y - 11 * Math.sin(a - 0.4)} ${x - 11 * Math.cos(a + 0.4)},${y - 11 * Math.sin(a + 0.4)}`}
          fill="var(--v)"
        />
        <text x={x + (out[0] >= 0 ? 8 : -8)} y={y - 8} fontSize={12.5} fontWeight={600} textAnchor={out[0] >= 0 ? "start" : "end"} fill="var(--v)">
          output
        </text>
      </svg>
      <div className="mt-1 text-center font-mono text-[12.5px] tabular-nums text-ink-2">
        ({out[0].toFixed(2)}, {out[1].toFixed(2)})
      </div>
    </div>
  );
}

function Stat({ label, value, sub, alert }: { label: string; value: string; sub: string; alert?: boolean }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2" style={alert ? { borderColor: "color-mix(in srgb, var(--critical) 45%, transparent)" } : undefined}>
      <div className="text-[12px] text-ink-3">{label}</div>
      <div className="text-[16px] font-semibold text-ink">{value}</div>
      <div className="text-[12.5px] text-ink-2">{sub}</div>
    </div>
  );
}
