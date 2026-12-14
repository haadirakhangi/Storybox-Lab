/** A collapsible "refresher" for students who need the background of a page (from an earlier notebook). */
export function Refresher({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="hide-in-lecture not-prose group mb-8 rounded-xl border border-line bg-surface">
      <summary className="sb-focus flex cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-3.5">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-[14px]" aria-hidden>
          ↺
        </span>
        <span className="text-[15.5px] font-medium text-ink">{title}</span>
        <span className="ml-auto text-[13px] text-ink-3 group-open:hidden">open</span>
        <span className="ml-auto hidden text-[13px] text-ink-3 group-open:inline">close</span>
      </summary>
      <div className="border-t border-line px-5 py-4">{children}</div>
    </details>
  );
}

/** What a language model outputs, and how it writes: one picture. */
export function OutputRefresher() {
  const bars = [
    ["time", 0.62],
    ["day", 0.14],
    ["little", 0.06],
    ["hill", 0.03],
  ] as const;
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
      <svg viewBox="0 0 540 200" className="w-full" role="img" aria-label="Text so far, the model, a probability for every next token, one drawn and appended">
        <rect x={8} y={74} width={130} height={44} rx={8} fill="var(--surface-2)" stroke="var(--border)" />
        <text x={73} y={101} textAnchor="middle" fontSize="15" fill="var(--ink)">
          Once upon a
        </text>
        <line x1={140} x2={178} y1={96} y2={96} stroke="var(--axis)" strokeWidth={2} markerEnd="url(#arr)" />
        <rect x={180} y={70} width={90} height={52} rx={10} fill="var(--q-soft)" stroke="var(--q)" />
        <text x={225} y={101} textAnchor="middle" fontSize="15" fill="var(--q)" fontWeight={600}>
          model
        </text>
        <line x1={272} x2={306} y1={96} y2={96} stroke="var(--axis)" strokeWidth={2} markerEnd="url(#arr)" />
        {bars.map(([w, p], i) => (
          <g key={w}>
            <text x={360} y={52 + i * 34} textAnchor="end" fontSize="14" fill="var(--ink)" fontFamily="var(--font-mono)">
              {w}
            </text>
            <rect x={368} y={40 + i * 34} width={p * 230} height={16} rx={3} fill="var(--q)" />
            <text x={374 + p * 230} y={53 + i * 34} fontSize="12.5" fill="var(--ink-2)">
              {Math.round(p * 100)}%
            </text>
          </g>
        ))}
        <text x={368} y={186} fontSize="12.5" fill="var(--ink-3)">
          … and a probability for all 8,192 tokens
        </text>
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--axis)" />
          </marker>
        </defs>
      </svg>
      <ol className="space-y-2 text-[15px] leading-snug text-ink">
        <li>
          <b>1.</b> Given the text so far, the model outputs one number (a <i>logit</i>) for each of the 8,192 tokens of its vocabulary.
        </li>
        <li>
          <b>2.</b> A softmax turns them into probabilities that add up to 100%: the bars.
        </li>
        <li>
          <b>3.</b> To write, we <b>draw</b> one token at random with these probabilities, append it, and repeat. A story of 150 tokens means 150 draws.
        </li>
        <li className="text-ink-2">This page is about how we draw. The numbers in the picture are made up.</li>
      </ol>
    </div>
  );
}

/** Attention in one picture: the query of "barked" against the keys of all three words. */
export function AttentionRefresher() {
  const words = ["The", "dog", "barked"];
  const weights = [0.1, 0.7, 0.2];
  const xs = [90, 270, 450];
  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
      <svg viewBox="0 0 540 230" className="w-full" role="img" aria-label="The query of 'barked' is compared with the key of every word; the scores become weights; the output mixes the values.">
        {/* weights as arcs from the query to each word */}
        {xs.map((x, i) => (
          <g key={i}>
            <path d={`M${xs[2]},72 C${xs[2]},20 ${x},20 ${x},62`} fill="none" stroke="var(--q)" strokeWidth={1 + weights[i] * 9} opacity={0.35 + weights[i] * 0.6} />
            <text x={x} y={i === 2 ? 50 : 30} textAnchor="middle" fontSize="13" fill="var(--ink-2)">
              {Math.round(weights[i] * 100)}%
            </text>
          </g>
        ))}
        {words.map((w, i) => (
          <g key={w}>
            <rect x={xs[i] - 52} y={150} width={104} height={34} rx={8} fill="var(--surface-2)" stroke="var(--border)" />
            <text x={xs[i]} y={172} textAnchor="middle" fontSize="15" fill="var(--ink)" fontWeight={i === 2 ? 600 : 400}>
              {w}
            </text>
            <rect x={xs[i] - 46} y={98} width={26} height={22} rx={5} fill="var(--k-soft)" stroke="var(--k)" />
            <text x={xs[i] - 33} y={114} textAnchor="middle" fontSize="12.5" fill="var(--k)" fontWeight={600}>
              k
            </text>
            <rect x={xs[i] + 20} y={98} width={26} height={22} rx={5} fill="var(--v-soft)" stroke="var(--v)" />
            <text x={xs[i] + 33} y={114} textAnchor="middle" fontSize="12.5" fill="var(--v)" fontWeight={600}>
              v
            </text>
            <line x1={xs[i]} x2={xs[i]} y1={150} y2={124} stroke="var(--axis)" />
          </g>
        ))}
        <rect x={xs[2] - 13} y={66} width={26} height={22} rx={5} fill="var(--q-soft)" stroke="var(--q)" />
        <text x={xs[2]} y={82} textAnchor="middle" fontSize="12.5" fill="var(--q)" fontWeight={600}>
          q
        </text>
        <text x={xs[2]} y={212} textAnchor="middle" fontSize="12.5" fill="var(--ink-3)">
          the word that is looking
        </text>
      </svg>
      <ol className="space-y-2 text-[15px] leading-snug text-ink">
        <li>
          <b>1.</b> Every word computes three vectors: a <span className="role-q">query</span> (“what am I looking for?”), a{" "}
          <span className="role-k">key</span> (“what do I offer?”) and a <span className="role-v">value</span> (“what I pass on”).
        </li>
        <li>
          <b>2.</b> The query of “barked” is compared with every key: the <b>score</b> is their dot product, one number per word.
        </li>
        <li>
          <b>3.</b> A softmax turns the scores into <b>weights</b> that add up to 100% (the thickness of the arcs).
        </li>
        <li>
          <b>4.</b> The output for “barked” is the weighted mix of the values: here mostly the value of “dog”.
        </li>
        <li className="text-ink-2">The weights in the picture are made up, to show the idea.</li>
      </ol>
    </div>
  );
}
