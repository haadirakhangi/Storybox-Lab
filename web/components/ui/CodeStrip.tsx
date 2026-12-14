/**
 * "From picture to code": the line(s) of the storybox package that compute what the widget shows, with the
 * widget's current numbers beneath. A tiny Python highlighter (no dependency): keywords, calls, numbers, comments.
 */

const KEYWORDS = new Set([
  "def", "return", "if", "else", "elif", "for", "in", "None", "True", "False", "and", "or", "not", "import", "from",
  "with", "as", "lambda", "while",
]);

function highlight(line: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(#.*$)|("[^"]*"|'[^']*')|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)(\s*\()?|(\s+)|(.)/g;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(line))) {
    const key = i++;
    if (m[1]) out.push(<span key={key} style={{ color: "var(--ink-3)", fontStyle: "italic" }}>{m[1]}</span>);
    else if (m[2]) out.push(<span key={key} style={{ color: "var(--good)" }}>{m[2]}</span>);
    else if (m[3]) out.push(<span key={key} style={{ color: "var(--predict)" }}>{m[3]}</span>);
    else if (m[4]) {
      const word = m[4];
      if (KEYWORDS.has(word)) out.push(<span key={key} style={{ color: "var(--predict)", fontWeight: 600 }}>{word}</span>);
      else if (m[5]) out.push(<span key={key}><span style={{ color: "var(--accent)" }}>{word}</span>{m[5]}</span>);
      else out.push(<span key={key}>{word}</span>);
    } else out.push(<span key={key}>{m[0]}</span>);
  }
  return out;
}

export function CodeStrip({
  source,
  code,
  children,
}: {
  source: string;
  code: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="not-prose overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2 text-[12.5px] text-ink-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M8 6l-6 6 6 6M16 6l6 6-6 6" />
        </svg>
        <span className="font-mono">{source}</span>
      </div>
      <pre className="overflow-x-auto px-4 py-3 font-mono text-[14px] leading-relaxed text-ink">
        {code.split("\n").map((line, i) => (
          <div key={i}>{line ? highlight(line) : " "}</div>
        ))}
      </pre>
      {children && <div className="border-t border-line px-4 py-3">{children}</div>}
    </div>
  );
}
