"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Slider } from "@/components/ui/controls";
import { GuidedLayout, GuideTarget, ReadKey, Sym, useGuide, type Step } from "@/components/ui/Guide";
import { LineChart } from "@/components/viz/LineChart";
import { NOTEBOOK_HASHER, agreement, bandMatches, canonical, jaccard, lshProb, shingles, signature } from "@/lib/math/dedup";
import { BandsRowsControls, InTheCode, Mini, useBandsRows, wordDiff } from "./shared";

/**
 * Scene 5: real near-duplicate pairs of the Notebook 3 dev split (tools/export_dedup.py), with the notebook's hash
 * functions, the student's bands and rows, and the verification threshold. What is found per kind of edit, what is
 * missed and why (never a candidate, or rejected by the check), and how many pairs of different stories LSH sends
 * to the check.
 */

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const s = (v: unknown) => String(v);
const pc = (v: number) => `${Math.round(v * 100)}%`;

const KINDS: Record<string, string> = {
  add_sentence: "A sentence added",
  drop_sentence: "A sentence removed",
  header_footer: "Header or footer added",
  punct_case: "Punctuation or case changed",
  truncate: "Cut off early",
  word_subst: "Words replaced",
  name_swap: "Names changed",
};

type Raw = { meta: { source: string; pairs: number }; docs: string[]; pairs: { kind: string; a: number; b: number; j: number }[] };
type Data = Raw & { sigs: number[][]; group: number[]; exact: boolean[]; jac: number[] };

function useDedupData(): Data | null | "missing" {
  const [raw, setRaw] = useState<Raw | null | "missing">(null);
  useEffect(() => {
    fetch(`${BASE}/data/dedup/pairs.json`)
      .then((r): Promise<Raw | "missing"> | "missing" => (r.ok ? (r.json() as Promise<Raw>) : "missing"))
      .then((v) => setRaw(v))
      .catch(() => setRaw("missing"));
  }, []);
  return useMemo(() => {
    if (raw === null || raw === "missing") return raw;
    const sh = raw.docs.map((t) => shingles(t));
    const sigs = sh.map((x) => signature(NOTEBOOK_HASHER, x));
    // the documents of one story (an original and its near duplicates) form a group
    const parent = raw.docs.map((_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    for (const p of raw.pairs) parent[find(p.b)] = find(p.a);
    return {
      ...raw,
      sigs,
      group: raw.docs.map((_, i) => find(i)),
      exact: raw.pairs.map((p) => canonical(raw.docs[p.a]) === canonical(raw.docs[p.b])),
      jac: raw.pairs.map((p) => jaccard(sh[p.a], sh[p.b])),
    };
  }, [raw]);
}

type Eval = {
  found: number;
  perKind: Record<string, { n: number; found: number; rejected: number; never: number; exact: number; medianJ: number }>;
  status: ("found" | "rejected" | "never")[];
  cross: number;
  merged: number;
  totalCross: number;
};

function evaluate(d: Data, b: number, r: number, thr: number): Eval {
  const status = d.pairs.map((p) => {
    const cand = bandMatches(d.sigs[p.a], d.sigs[p.b], b, r).some(Boolean);
    if (!cand) return "never" as const;
    return agreement(d.sigs[p.a], d.sigs[p.b]) >= thr ? ("found" as const) : ("rejected" as const);
  });
  const perKind: Eval["perKind"] = {};
  d.pairs.forEach((p, i) => {
    const k = (perKind[p.kind] ??= { n: 0, found: 0, rejected: 0, never: 0, exact: 0, medianJ: 0 });
    k.n++;
    k[status[i]]++;
    if (d.exact[i]) k.exact++;
  });
  for (const kind of Object.keys(perKind)) {
    const js = d.pairs.map((p, i) => (p.kind === kind ? d.jac[i] : NaN)).filter(Number.isFinite).sort((x, y) => x - y);
    perKind[kind].medianJ = js[Math.floor(js.length / 2)];
  }
  // candidate pairs between documents of different stories: every one is a needless check
  const n = d.docs.length;
  const seen = new Set<number>();
  let merged = 0;
  for (let band = 0; band < b; band++) {
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const key = d.sigs[i].slice(band * r, (band + 1) * r).join(",");
      const m = buckets.get(key);
      if (m) m.push(i);
      else buckets.set(key, [i]);
    }
    for (const members of buckets.values()) {
      if (members.length < 2) continue;
      for (let x = 0; x < members.length; x++)
        for (let y = x + 1; y < members.length; y++) {
          const i = members[x];
          const j = members[y];
          if (d.group[i] === d.group[j]) continue;
          const id = i * n + j;
          if (seen.has(id)) continue;
          seen.add(id);
          if (agreement(d.sigs[i], d.sigs[j]) >= thr) merged++;
        }
    }
  }
  let totalCross = 0;
  const sizes = new Map<number, number>();
  d.group.forEach((g) => sizes.set(g, (sizes.get(g) ?? 0) + 1));
  for (const c of sizes.values()) totalCross += c * (n - c);
  totalCross /= 2;
  return { found: status.filter((x) => x === "found").length, perKind, status, cross: seen.size, merged, totalCross };
}

const STEPS: Step[] = [
  {
    id: "kind",
    do: <>In the table, click the kind of edit that is found least often.</>,
    target: "table",
    check: (e) => e.type === "kind" && e.isMin === true,
    observe: (e) => (
      <>
        {s(e.label)}: found in {s(e.found)} of {s(e.n)} pairs. {s(e.rejected)} became candidates but failed the check, {s(e.never)} never became
        candidates. Their median J is only {s(e.j)}: every changed word breaks the shingles around it.
      </>
    ),
  },
  {
    id: "pair",
    do: (
      <>
        Below the table, click <b>Show another pair</b> and compare the two texts.
      </>
    ),
    target: "viewer",
    check: (e) => e.type === "pair",
    observe: (e) => (
      <>
        This pair has J = {s(e.j)}. Its signatures agree in {s(e.agree)} of the entries and {s(e.bands)} of {s(e.b)} bands match, so it is {s(e.status)}.
      </>
    ),
  },
  {
    id: "many",
    do: (
      <>
        Click the setting <b>64 × 2</b> above the table.
      </>
    ),
    target: "presets",
    check: (e) => e.type === "br" && e.b === 64 && e.r === 2,
    observe: (e) => (
      <>
        Found: {s(e.found0)} → {s(e.found1)} of the {s(e.total)} pairs, only a few more. But pairs of <em>different</em> stories sent to the check went
        from {s(e.cross0)} to {s(e.cross1)}. Each is a comparison for nothing, and on 3.2 million documents that is where the time goes.
      </>
    ),
  },
  {
    id: "thr",
    do: (
      <>
        Lower the <b>check threshold</b> to 0.5.
      </>
    ),
    target: "thr",
    reveals: ["thr"],
    check: (e) => e.type === "thr" && Number(e.thr) <= 0.5,
    observe: (e) => (
      <>
        Found: {s(e.found0)} → {s(e.found1)}; “Names changed” is now found in {s(e.names)} of the pairs, and {s(e.merged)} pairs of different stories were
        merged by mistake. Whether a story with every name changed still counts as a duplicate is a choice you make with this threshold.
      </>
    ),
  },
];

export function RealPairs() {
  const guide = useGuide("dedup-real", STEPS);
  const data = useDedupData();
  const { b, r } = useBandsRows();
  const [thr, setThr] = useState(0.7);
  const [kind, setKind] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const ev = useMemo(() => (data && data !== "missing" ? evaluate(data, b, r, thr) : null), [data, b, r, thr]);
  const evRef = useRef(ev);
  useEffect(() => {
    evRef.current = ev;
  }, [ev]);

  if (data === null) return <div className="not-prose h-[420px] animate-pulse rounded-2xl border border-line bg-surface-2" />;
  if (data === "missing" || !ev)
    return (
      <div className="not-prose rounded-2xl border border-dashed border-line px-5 py-10 text-center text-ink-3">
        The pairs of the dev split are not here yet: run <code className="font-mono">tools/export_dedup.py</code>.
      </div>
    );

  const kinds = Object.keys(ev.perKind).sort((x, y) => ev.perKind[y].found / ev.perKind[y].n - ev.perKind[x].found / ev.perKind[x].n);
  const minKind = kinds[kinds.length - 1];
  const pairsOfKind = kind ? data.pairs.map((p, i) => ({ p, i })).filter((x) => x.p.kind === kind) : [];
  const sel = pairsOfKind.length ? pairsOfKind[pick % pairsOfKind.length] : null;

  // measured share found against J, in bins of 0.1 with at least 5 pairs, and the LSH curve
  const bins: { x: number; y: number }[] = [];
  for (let lo = 0; lo < 1; lo += 0.1) {
    const idx = data.jac.map((j, i) => (j >= lo - 1e-9 && (j < lo + 0.1 - 1e-9 || (lo >= 0.9 && j <= 1)) ? i : -1)).filter((i) => i >= 0);
    if (idx.length >= 5) bins.push({ x: lo + 0.05, y: idx.filter((i) => ev.status[i] === "found").length / idx.length });
  }

  const describe = (i: number, bb: number, rr: number, t: number) => {
    const p = data.pairs[i];
    const m = bandMatches(data.sigs[p.a], data.sigs[p.b], bb, rr).filter(Boolean).length;
    const ag = agreement(data.sigs[p.a], data.sigs[p.b]);
    const st = m === 0 ? "never a candidate" : ag >= t ? "found" : `a candidate, but rejected by the check (${pc(ag)} < ${pc(t)})`;
    return { j: data.jac[i].toFixed(2), agree: pc(ag), bands: m, b: bb, status: st };
  };

  return (
    <GuidedLayout guide={guide}>
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <BandsRowsControls
            guide={guide}
            onChange={(n) => {
              const before = evRef.current!;
              const after = evaluate(data, n.b, n.r, thr);
              guide.report({ type: "br", b: n.b, r: n.r, found0: before.found, found1: after.found, cross0: before.cross, cross1: after.cross, total: data.pairs.length });
            }}
          />
          <GuideTarget guide={guide} id="thr" className="w-56 p-1">
            <Slider
              label="check threshold"
              hint="the notebook: 0.7"
              value={thr}
              min={0.3}
              max={0.95}
              step={0.05}
              format={(v) => v.toFixed(2)}
              onChange={(v) => {
                const before = evRef.current!;
                const after = evaluate(data, b, r, v);
                setThr(v);
                const nm = after.perKind.name_swap;
                guide.report({ type: "thr", thr: v, found0: before.found, found1: after.found, merged: after.merged, names: nm ? `${nm.found} of ${nm.n}` : "?" });
              }}
            />
          </GuideTarget>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Mini label="near duplicates found" value={`${ev.found} of ${data.pairs.length}`} sub={`${pc(ev.found / data.pairs.length)} of the real pairs`} />
          <Mini
            label="pairs of different stories checked"
            value={ev.cross.toLocaleString("en")}
            sub={`of ${ev.totalCross.toLocaleString("en")} such pairs: needless checks`}
            tone={ev.cross > 100 ? "bad" : undefined}
          />
          <Mini label="different stories merged" value={ev.merged} sub="by mistake, after the check" tone={ev.merged > 0 ? "bad" : "good"} />
        </div>

        <GuideTarget guide={guide} id="table" block className="mt-4">
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-[13.5px]">
              <thead className="bg-surface-2 text-left text-[12px] uppercase tracking-wide text-ink-3">
                <tr>
                  <th className="px-3 py-2 font-medium">kind of edit</th>
                  <th className="px-3 py-2 text-right font-medium">median J</th>
                  <th className="px-3 py-2 font-medium">found · rejected by the check · never a candidate</th>
                  <th className="px-3 py-2 text-right font-medium" title="identical canonical forms after extraction: exact deduplication already removes them">
                    exact dups
                  </th>
                </tr>
              </thead>
              <tbody>
                {kinds.map((k) => {
                  const v = ev.perKind[k];
                  return (
                    <tr
                      key={k}
                      data-kind={k}
                      onClick={() => {
                        setKind(k);
                        setPick(0);
                        guide.report({ type: "kind", kind: k, isMin: k === minKind, label: KINDS[k] ?? k, n: v.n, found: v.found, rejected: v.rejected, never: v.never, j: v.medianJ.toFixed(2) });
                      }}
                      className="cursor-pointer border-t border-line hover:bg-surface-2"
                      style={kind === k ? { background: "var(--q-soft)" } : undefined}
                    >
                      <td className="px-3 py-1.5 text-ink">
                        <button className="sb-focus text-left">{KINDS[k] ?? k}</button>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-ink-2">{v.medianJ.toFixed(2)}</td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <div className="flex h-3 w-28 shrink-0 overflow-hidden rounded-sm bg-[var(--grid)]" aria-hidden>
                            <span style={{ width: `${(100 * v.found) / v.n}%`, background: "var(--v)" }} />
                            <span style={{ width: `${(100 * v.rejected) / v.n}%`, background: "var(--warning)" }} />
                          </div>
                          <span className="whitespace-nowrap font-mono text-[12.5px] tabular-nums text-ink-2">
                            {v.found} · {v.rejected} · {v.never} <span className="text-ink-3">of {v.n}</span>
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums text-ink-2">{v.exact}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GuideTarget>

        {kind && sel && (
          <GuideTarget guide={guide} id="viewer" block className="mt-4">
            <PairView
              label={KINDS[kind] ?? kind}
              a={data.docs[sel.p.a]}
              b={data.docs[sel.p.b]}
              info={describe(sel.i, b, r, thr)}
              index={pick % pairsOfKind.length}
              count={pairsOfKind.length}
              onNext={() => {
                const next = pick + 1;
                setPick(next);
                guide.report({ type: "pair", ...describe(pairsOfKind[next % pairsOfKind.length].i, b, r, thr) });
              }}
            />
          </GuideTarget>
        )}

        <div className="mt-5">
          <LineChart
            title="Share of the pairs found, by their true similarity"
            series={[
              { id: "theory", label: "LSH alone: 1 − (1 − Jʳ)ᵇ", color: "var(--ink-3)", dash: "5 4", width: 2, points: Array.from({ length: 101 }, (_, i) => ({ x: i / 100, y: lshProb(i / 100, b, r) })) },
              { id: "measured", label: "measured, after the check", color: "var(--q)", mode: "line+markers", width: 2.4, points: bins },
            ]}
            height={230}
            xLabel="true Jaccard similarity of the pair"
            yLabel="share found"
            xDomain={[0, 1]}
            yDomain={[0, 1]}
            xFormat={(v) => v.toFixed(1)}
            yFormat={(v) => pc(v)}
            vlines={[{ x: thr, label: `check: ${thr.toFixed(2)}` }]}
            caption={`${data.pairs.length} real pairs from the Notebook 3 dev split: a near duplicate and the clean document it was made from, both after extraction (Section 2).`}
          />
        </div>
        <ReadKey
          items={[
            { sym: Sym.box("var(--v)"), label: "found: a candidate, and the signatures agree enough" },
            { sym: Sym.box("var(--warning)"), label: "a candidate, but rejected by the check" },
            { sym: Sym.box("var(--grid)"), label: "never a candidate: no band agreed" },
          ]}
        />
        <InTheCode
          title="near_duplicate_clusters"
          source="storybox/dedup.py · near_duplicate_clusters"
          code={`pairs = lsh_candidates(signatures, bands, rows)\nagree = (signatures[pairs[:, 0]] == signatures[pairs[:, 1]]).mean(axis=1)\nfor i, j in pairs[agree >= threshold]:   # the check\n    uf.union(int(i), int(j))           # same cluster: keep only one document`}
        >
          <div className="font-mono text-[12.5px] text-ink-2">
            bands = {b}, rows = {r}, threshold = {thr.toFixed(2)} → {ev.found} of {data.pairs.length} pairs in one cluster
          </div>
        </InTheCode>
      </div>
    </GuidedLayout>
  );
}

function PairView({
  label,
  a,
  b,
  info,
  index,
  count,
  onNext,
}: {
  label: string;
  a: string;
  b: string;
  info: { j: string; agree: string; bands: number; b: number; status: string };
  index: number;
  count: number;
  onNext: () => void;
}) {
  const diff = useMemo(() => wordDiff(a, b), [a, b]);
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="text-[14.5px] font-semibold text-ink">
          {label}: pair {index + 1} of {count}
        </div>
        <div className="text-[13.5px] text-ink-2">
          J = <b className="font-mono">{info.j}</b> · signatures agree in <b className="font-mono">{info.agree}</b> · {info.bands} of {info.b} bands match →{" "}
          <b>{info.status}</b>
        </div>
        <div className="ml-auto">
          <Button onClick={onNext}>Show another pair</Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <DiffText title="The original (clean document)" color="var(--q)" ops={diff} side="a" />
        <DiffText title="The near duplicate" color="var(--k)" ops={diff} side="b" />
      </div>
    </div>
  );
}

function DiffText({ title, color, ops, side }: { title: string; color: string; ops: ReturnType<typeof wordDiff>; side: "a" | "b" }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 text-[12.5px] font-semibold uppercase tracking-wide" style={{ color }}>
        {title}
      </div>
      <p className="max-h-[240px] overflow-y-auto rounded-lg bg-surface-2 px-3 py-2 text-[13.5px] leading-relaxed text-ink">
        {ops
          .filter((o) => o.kind === "same" || (side === "a" ? o.kind === "del" : o.kind === "ins"))
          .map((o, i) =>
            o.kind === "same" ? (
              <span key={i}>{o.word} </span>
            ) : (
              <span key={i}>
                <mark className="rounded px-0.5" style={{ background: side === "a" ? "var(--q-soft)" : "var(--k-soft)", color: "var(--ink)", outline: `1px solid ${color}` }}>
                  {o.word}
                </mark>{" "}
              </span>
            ),
          )}
      </p>
    </div>
  );
}
