"use client";

import { useState } from "react";
import {
  GuidedLayout,
  GuideTarget,
  ReadKey,
  Sym,
  useGuide,
  type Step,
} from "@/components/ui/Guide";
import { useWidth } from "@/lib/useSize";
import { InTheCode } from "../dedup/shared";
import { MAX_CHARS, clean, row, useAnalysis, useCharGPT } from "./model";
import {
  CharStrip,
  MapCanvas,
  ModelStatus,
  NOTEBOOK_SENTENCE,
  pct,
  shown,
} from "./shared";

/**
 * Scene 1 (Section 5.3): all 48 heads of the trained model on one text. Pick a head in the grid, click a character:
 * where that character looks. Next to it, what the head does on average on validation text (tools/export_char_gpt.py).
 */

const s = (v: unknown) => String(v);

const STEPS: Step[] = [
  {
    id: "word",
    do: (
      <>
        In the grid, pick <b>layer 2, head 5</b>.
      </>
    ),
    target: "grid",
    check: (e) => e.type === "head" && e.l === 2 && e.h === 5,
    observe: (e) => (
      <>
        Measured on validation text, this head puts {s(e.word)} of a letter’s
        attention on the space in front of its word. Let’s see that on our
        sentence.
      </>
    ),
  },
  {
    id: "letter",
    do: (
      <>
        Click a letter inside a word, for example the <b>r</b> of “park”.
      </>
    ),
    target: "strip",
    check: (e) =>
      e.type === "query" &&
      e.l === 2 &&
      e.h === 5 &&
      e.letter === true &&
      (e.start as number) >= 0,
    observe: (e) => (
      <>
        “{s(e.char)}” looks {s(e.wStart)} at the space in front of “{s(e.word)}
        ”, where its word begins. Every letter of a word looks at that same
        space, so this head tells the layers above where the current word
        started.
      </>
    ),
  },
  {
    id: "local",
    do: (
      <>
        Now pick <b>layer 1, head 3</b>.
      </>
    ),
    target: "grid",
    check: (e) => e.type === "head" && e.l === 1 && e.h === 3,
    observe: (e) => (
      <>
        A different job: this head spreads over the last few characters (
        {s(e.top)}). On validation text, {s(e.local)} of its attention goes to
        the last three characters. Several heads in layers 1 and 2 do this;
        together they see the end of the current word.
      </>
    ),
  },
  {
    id: "far",
    do: <>Pick any head in layer 0.</>,
    target: "grid",
    check: (e) => e.type === "head" && e.l === 0,
    observe: (e) => (
      <>
        Layer 0 looks far back, {s(e.dist)} characters on average, and spreads
        its attention thinly over spaces and punctuation. At that point the
        model knows only each character and its position, not yet the words.
      </>
    ),
  },
];

export function HeadExplorer() {
  const guide = useGuide("heads-explore", STEPS);
  const { meta } = useCharGPT();
  const [raw, setRaw] = useState(NOTEBOOK_SENTENCE);
  const text = clean(raw, meta);
  const { a, busy } = useAnalysis(text);
  const [sel, setSel] = useState({ l: 0, h: 0 });
  const [q, setQ] = useState(NOTEBOOK_SENTENCE.length - 2);
  // thumbnails shrink on a phone: the grid is a 44px label column + 8 × (thumbnail + 4px padding) + 8 gaps of 4px
  const [cardRef, cardW] = useWidth<HTMLDivElement>(640);
  const thumb = Math.max(22, Math.min(36, Math.floor((cardW - 8 - 44 - 64) / 8)));
  const T = a?.text.length ?? 0;
  const query = Math.min(q, Math.max(0, T - 1));
  const stats = meta?.heads.find((x) => x.layer === sel.l && x.head === sel.h);
  const w = a ? row(a, sel.l, sel.h, query) : undefined;
  const top = w
    ? [...w]
        .map((x, i) => [x, i] as const)
        .sort((p, r) => r[0] - p[0])
        .slice(0, 3)
    : [];
  const topText = (ww: Float32Array | undefined, t: number) =>
    ww && a
      ? [...ww]
          .map((x, i) => [x, i] as const)
          .sort((p, r) => r[0] - p[0])
          .slice(0, 3)
          .map(
            ([x, i]) =>
              `${i === t ? "itself" : `“${shown(a.text[i])}”`} ${pct(x)}`,
          )
          .join(", ")
      : "";

  const pickHead = (l: number, h: number) => {
    setSel({ l, h });
    const st = meta?.heads.find((x) => x.layer === l && x.head === h);
    guide.report({
      type: "head",
      l,
      h,
      word: st ? pct(st.word) : "",
      local: st ? pct(st.local) : "",
      dist: st ? st.dist.toFixed(0) : "",
      top: a ? topText(row(a, l, h, query), query) : "",
    });
  };
  const pickQuery = (t: number) => {
    setQ(t);
    if (!a) return;
    const c = a.text[t];
    let start = -1;
    for (let i = t - 1; i >= 0; i--)
      if (a.text[i] === " ") {
        start = i;
        break;
      }
    const word = a.text.slice(start + 1).split(/[ .,!?;:"]/)[0];
    const ww = row(a, sel.l, sel.h, t);
    guide.report({
      type: "query",
      l: sel.l,
      h: sel.h,
      char: c,
      letter: /[a-zA-Z]/.test(c),
      start,
      word,
      wStart: start >= 0 ? pct(ww[start]) : "",
    });
  };

  return (
    <GuidedLayout guide={guide}>
      <div ref={cardRef} className="rounded-2xl border border-line bg-surface p-5">
        <label className="block text-[14px] text-ink-2" htmlFor="heads-text">
          the text (try your own, up to {MAX_CHARS} characters)
        </label>
        <textarea
          id="heads-text"
          className="sb-focus mt-1 w-full rounded-lg border border-line bg-surface-2 p-2 font-mono text-[14px] text-ink"
          rows={2}
          maxLength={MAX_CHARS}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        <ModelStatus busy={busy} />
        {a && (
          <>
            <GuideTarget guide={guide} id="strip" block className="mt-3 p-1">
              <CharStrip
                text={a.text}
                query={query}
                weights={w}
                onPick={pickQuery}
              />
            </GuideTarget>
            <p className="mt-2 text-[13.5px] text-ink-2">
              <b className="text-ink">
                “{shown(a.text[query])}” (position {query})
              </b>{" "}
              in layer {sel.l}, head {sel.h} looks at:{" "}
              {top.map(([x, i]) => (
                <span key={i} className="mr-2 font-mono">
                  {i === query ? "itself" : `“${shown(a.text[i])}”`} {pct(x)}
                </span>
              ))}
            </p>

            <div className="mt-5 flex flex-col gap-5">
              <GuideTarget guide={guide} id="grid" block className="p-1">
                <div className="mb-1 text-[13px] font-semibold text-ink-2">
                  all 48 heads (click one)
                </div>
                <div className="grid w-fit grid-cols-[auto_repeat(8,auto)] items-center gap-1">
                  <div />
                  {Array.from({ length: 8 }, (_, h) => (
                    <div key={h} className="text-center text-[11px] text-ink-3">
                      h{h}
                    </div>
                  ))}
                  {Array.from({ length: 6 }, (_, l) => (
                    <Row key={l} l={l}>
                      {Array.from({ length: 8 }, (_, h) => {
                        const on = sel.l === l && sel.h === h;
                        return (
                          <button
                            key={h}
                            type="button"
                            data-head={`${l}-${h}`}
                            aria-label={`layer ${l}, head ${h}`}
                            aria-pressed={on}
                            onClick={() => pickHead(l, h)}
                            className="sb-focus rounded-sm p-[2px]"
                            style={{
                              outline: on
                                ? "2px solid var(--q)"
                                : "1px solid var(--line)",
                            }}
                          >
                            <MapCanvas a={a} layer={l} head={h} size={thumb} />
                          </button>
                        );
                      })}
                    </Row>
                  ))}
                </div>
              </GuideTarget>
              <div className="flex min-w-0 flex-wrap items-start gap-x-6 gap-y-3">
                <div>
                  <div className="mb-1 text-[13px] font-semibold text-ink-2">
                    layer {sel.l}, head {sel.h}: the whole map (click a row)
                  </div>
                  <MapCanvas
                    a={a}
                    layer={sel.l}
                    head={sel.h}
                    size={Math.min(260, Math.max(120, T * 4))}
                    row={query}
                    onRow={pickQuery}
                  />
                </div>
                <div className="flex min-w-[240px] flex-1 flex-col gap-2 pt-6">
                  {stats && (
                    <dl className="grid max-w-[300px] grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg border border-line px-3 py-2 text-[13.5px]">
                      <dt className="text-ink-2">on the last 1–3 characters</dt>
                      <dd className="text-right font-mono tabular-nums text-ink">
                        {pct(stats.local)}
                      </dd>
                      <dt className="text-ink-2">
                        on the space before the word
                      </dt>
                      <dd className="text-right font-mono tabular-nums text-ink">
                        {pct(stats.word)}
                      </dd>
                      <dt className="text-ink-2">looks back, on average</dt>
                      <dd className="text-right font-mono tabular-nums text-ink">
                        {stats.dist.toFixed(0)} chars
                      </dd>
                    </dl>
                  )}
                  <p className="text-[12.5px] text-ink-3">
                    This head on 40 windows of validation text.
                  </p>
                </div>
              </div>
            </div>
          </>
        )}
        <ReadKey
          items={[
            {
              sym: Sym.box("transparent", "var(--q)"),
              label: "the chosen character (the query)",
            },
            {
              sym: Sym.box("color-mix(in srgb, var(--v) 80%, var(--surface))"),
              label: "where it looks: darker = more attention",
            },
            {
              sym: <span className="font-mono text-[12px] text-ink-3">␣</span>,
              label: "a space",
            },
            {
              sym: Sym.box("var(--surface-2)"),
              label: "map: later characters (masked)",
            },
          ]}
        />
        <InTheCode
          title="the attention maps of Section 5.3"
          source="Notebook 2 · Section 5.3, attention_maps (given code)"
          code={`for blk in model.blocks:\n    blk.attn.fused, blk.attn.keep_att = False, True\nmodel(torch.tensor([[stoi[c] for c in text]], device=device))\nmaps = [blk.attn.att[0].cpu() for blk in model.blocks]   # one (H, T, T) tensor per layer`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            maps[{sel.l}][{sel.h}][{query}] = the row of “
            {a ? shown(a.text[query]) : ""}” · {T} characters
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function Row({ l, children }: { l: number; children: React.ReactNode }) {
  return (
    <>
      <div className="pr-1 text-right text-[11px] text-ink-3">layer {l}</div>
      {children}
    </>
  );
}
