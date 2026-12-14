"use client";

import { useEffect, useRef, useState } from "react";
import { Toggle } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { InTheCode, Mini } from "../dedup/shared";
import { row, useAnalysis } from "./model";
import { CharStrip, ModelStatus, pct, shown } from "./shared";

/**
 * Scene 2: a made-up name, three times. The bits the model needs for each character; the second and third time the
 * name is almost free. Head 7 of layer 5 looks at the character after the earlier occurrence (an induction head);
 * switched off (output zeroed before W_O), the copying is gone.
 */

const s = (v: unknown) => String(v);
const template = (n: string) => `Once upon a time, there was a girl named ${n}. ${n} liked to play outside. One day, ${n} found a ball.`;
const COPY_HEADS = [
  { id: "5-7", label: "layer 5, head 7" },
  { id: "5-3", label: "layer 5, head 3" },
];
const occurrences = (text: string, name: string) => {
  const out: number[] = [];
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) out.push(i);
  return out;
};
/** bits for the letters after the first one (the first letter of a name can't be guessed) */
const nameBits = (bits: number[], at: number[], len: number) => at.map((p) => bits.slice(p, p + len - 1).reduce((x, y) => x + y, 0));

const STEPS: Step[] = [
  {
    id: "second",
    do: (
      <>
        Click a letter of the <b>second</b> Zorbina, for example its <b>o</b>.
      </>
    ),
    target: "strip",
    check: (e) => e.type === "query" && e.occ === 1 && (e.k as number) >= 1,
    observe: (e) =>
      e.isNext ? (
        <>
          This “{s(e.char)}” cost {s(e.b1)} bits the first time and {s(e.b2)} now. Head 7 of layer 5 looks {s(e.w)} at “{s(e.target)}”: the letter
          that came <i>after</i> “{s(e.prefix)}” the first time, which is exactly the next letter here. The head finds the earlier copy and passes on
          what followed.
        </>
      ) : (
        <>
          This “{s(e.char)}” cost {s(e.b1)} bits the first time and {s(e.b2)} now. Head 7 of layer 5 looks {s(e.w)} at “{s(e.target)}”. Try the “o”:
          there the head looks at the letter that followed “Zo” the first time.
        </>
      ),
  },
  {
    id: "off",
    do: (
      <>
        Switch off <b>layer 5, head 7</b>.
      </>
    ),
    target: "off",
    reveals: ["off"],
    check: (e) => e.type === "analysis" && (e.off as string[]).includes("5-7"),
    observe: (e) => (
      <>
        The second {s(e.name)} now costs {s(e.s2)} bits instead of {s(e.s2on)}. Without this one head out of 48, the model can hardly copy the name any
        more. (Switch off head 3 of layer 5 as well, and the copying is gone completely.)
      </>
    ),
  },
  {
    id: "own",
    do: (
      <>
        Switch the heads back on and type a name you invent into <b>the name</b>.
      </>
    ),
    target: "name",
    reveals: ["name"],
    check: (e) => e.type === "analysis" && (e.off as string[]).length === 0 && e.name !== "Zorbina" && (e.name as string).length >= 3,
    observe: (e) => (
      <>
        {s(e.name)}: {s(e.s1)} bits the first time, {s(e.s2)} the second, {s(e.s3)} the third. The model has never seen this name, yet it copies it
        after one look.
      </>
    ),
  },
];

export function NameCopy() {
  const guide = useGuide("heads-copy", STEPS);
  const [name, setName] = useState("Zorbina");
  const [off, setOff] = useState<string[]>([]);
  const n = name.length >= 2 ? name : "Zorbina";
  const text = template(n);
  const { a, busy } = useAnalysis(text, off);
  const at = occurrences(text, n);
  const [q, setQ] = useState(at[1] + 1);
  const lastOn = useRef<number[] | null>(null);

  const sums = a && a.text === text ? nameBits(a.bits, at, n.length) : null;
  // report every finished analysis, so that the steps can use the new numbers
  useEffect(() => {
    if (!a || a.text !== text) return;
    const sm = nameBits(a.bits, occurrences(a.text, n), n.length);
    if (a.off.length === 0) lastOn.current = sm;
    guide.report({
      type: "analysis",
      off: a.off,
      name: n,
      s1: sm[0]?.toFixed(1),
      s2: sm[1]?.toFixed(1),
      s3: sm[2]?.toFixed(1),
      s2on: lastOn.current?.[1]?.toFixed(1) ?? "?",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a]);

  const query = a ? Math.min(q, a.text.length - 1) : q;
  const w = a ? row(a, 5, 7, query) : undefined;
  const marks = new Set(at.flatMap((p) => Array.from({ length: n.length }, (_, k) => p + k)));

  const pick = (t: number) => {
    setQ(t);
    if (!a) return;
    const occ = at.findIndex((p) => t >= p && t < p + n.length);
    const k = occ >= 0 ? t - at[occ] : -1;
    const ww = row(a, 5, 7, t);
    let best = 0;
    for (let i = 0; i < ww.length; i++) if (ww[i] > ww[best]) best = i;
    guide.report({
      type: "query",
      occ,
      k,
      char: a.text[t],
      b1: occ >= 1 && k >= 1 ? a.bits[at[0] + k - 1].toFixed(1) : "",
      b2: occ >= 1 && k >= 1 ? a.bits[t - 1].toFixed(1) : "",
      w: pct(ww[best]),
      target: shown(a.text[best]),
      prefix: occ >= 0 ? n.slice(0, k + 1) : "",
      isNext: occ >= 1 && best === at[0] + k + 1,
    });
  };
  const toggle = (id: string, on: boolean) => setOff(on ? off.filter((x) => x !== id) : [...off, id]);

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          {guide.visible("name") && (
            <GuideTarget guide={guide} id="name" className="p-1">
              <label className="block text-[14px] text-ink-2" htmlFor="copy-name">
                the name
              </label>
              <input
                id="copy-name"
                className="sb-focus mt-1 w-44 rounded-lg border border-line bg-surface-2 px-2 py-1 font-mono text-[15px] text-ink"
                value={name}
                maxLength={14}
                onChange={(e) => setName(e.target.value.replace(/[^A-Za-z]/g, "").replace(/^./, (c) => c.toUpperCase()))}
              />
            </GuideTarget>
          )}
          {guide.visible("off") && (
            <GuideTarget guide={guide} id="off" className="p-1">
              <div className="flex flex-col gap-1">
                {COPY_HEADS.map((h) => (
                  <Toggle key={h.id} label={h.label} checked={!off.includes(h.id)} onChange={(on) => toggle(h.id, on)} color="var(--q)" />
                ))}
              </div>
            </GuideTarget>
          )}
        </div>
        <ModelStatus busy={busy} />
        {a && (
          <>
            <GuideTarget guide={guide} id="strip" block className="mt-3 p-1">
              <CharStrip text={a.text} query={query} weights={w} bits={a.bits} marks={marks} onPick={pick} />
            </GuideTarget>
            <p className="mt-2 text-[13.5px] text-ink-2">
              <b className="text-ink">“{shown(a.text[query])}”</b> in layer 5, head 7 looks at:{" "}
              {w &&
                [...w]
                  .map((x, i) => [x, i] as const)
                  .sort((p, r) => r[0] - p[0])
                  .slice(0, 3)
                  .map(([x, i]) => (
                    <span key={i} className="mr-2 font-mono">
                      “{shown(a.text[i])}” (pos. {i}) {pct(x)}
                    </span>
                  ))}
            </p>
          </>
        )}
        {sums && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {sums.map((b, i) => (
              <Mini key={i} label={`${["first", "second", "third"][i]} “${n}”`} value={`${b.toFixed(1)} bits`} sub={`for the ${n.length - 1} letters after “${n[0]}”`} tone={i > 0 && b > 15 ? "bad" : undefined} />
            ))}
          </div>
        )}
        <ReadKey
          items={[
            { sym: Sym.box("var(--k)"), label: "bits the model needed for this character (taller = more surprised)" },
            { sym: <span className="font-mono text-[12px] underline decoration-[var(--k)] decoration-2">Zo</span>, label: "the name" },
            { sym: Sym.box("color-mix(in srgb, var(--v) 80%, var(--surface))"), label: "where layer 5, head 7 looks from the chosen character" },
          ]}
        />
        <InTheCode
          title="bits per character, and switching a head off"
          source="bits: the loss of Section 4 in bits · switching off: this page only (the head’s output set to 0 before W_O)"
          code={`logits = model(idx)                                   # (1, T, vocab)\nbits = F.cross_entropy(logits[0, :-1], idx[0, 1:], reduction="none") / math.log(2)\n\n# switching off head h of a layer: zero its d_h columns of y before self.proj\ny[..., h * dh:(h + 1) * dh] = 0`}
        />
      </div>
    </GuidedLayout>
  );
}
