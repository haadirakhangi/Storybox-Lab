import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { PAGES } from "@/lib/course";
import { GLOSSARY } from "@/lib/glossary";

export const metadata: Metadata = {
  title: "Glossary",
  description: "The terms used in the StoryBox Lab explorations, in plain words.",
};

const GROUPS: { title: string; ids: string[] }[] = [
  { title: "Text and tokens", ids: ["token", "position", "distribution", "logits", "softmax"] },
  { title: "Attention and position", ids: ["attention", "query", "key", "value", "score", "weight", "dot", "headvec", "residual", "bag", "absolute", "distance"] },
  { title: "Rotary position embeddings", ids: ["pair", "angle", "speed", "theta", "rotatehalf", "costable"] },
  { title: "Writing text", ids: ["sampling", "temperature", "greedy", "entropy", "topk", "topp", "tail", "kvcache"] },
  { title: "Training runs", ids: ["run", "bpb", "validation", "trainloss", "seed", "lr", "warmup", "cosine", "clipping", "gradnorm", "microbatch", "fp16", "throughput"] },
];

/** Which pages use a term: read from the page texts at build time (content/<slug>.mdx). */
function usage(): Record<string, { href: string; title: string }[]> {
  const dir = join(process.cwd(), "content");
  const out: Record<string, { href: string; title: string }[]> = {};
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".mdx"))) {
    const slug = file.replace(/\.mdx$/, "");
    const page = PAGES.find((p) => p.href.endsWith(`/${slug}/`));
    if (!page) continue;
    const text = readFileSync(join(dir, file), "utf-8");
    const ids = new Set<string>();
    for (const m of text.matchAll(/<Term id="([a-z0-9]+)"/g)) ids.add(m[1]);
    for (const m of text.matchAll(/<Terms ids=\{\[([^\]]*)\]\}/g)) for (const q of m[1].matchAll(/"([a-z0-9]+)"/g)) ids.add(q[1]);
    for (const id of ids) (out[id] ??= []).push({ href: page.href, title: page.title });
  }
  return out;
}

export default function GlossaryPage() {
  const used = usage();
  const grouped = new Set(GROUPS.flatMap((g) => g.ids));
  const rest = Object.keys(GLOSSARY).filter((id) => !grouped.has(id));
  const groups = rest.length ? [...GROUPS, { title: "Other", ids: rest }] : GROUPS;

  return (
    <main className="mx-auto max-w-[880px] px-5 pt-12 pb-8">
      <div className="mb-3 text-[13px] font-medium tracking-wide text-ink-3">Reference</div>
      <h1 className="text-[2.2rem] font-bold tracking-tight text-ink">Glossary</h1>
      <p className="mt-2 max-w-[62ch] text-[1.05rem] text-ink-2">
        Every term the explorations use, in plain words. The same definitions appear when you point at a dotted word on a page.
      </p>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Groups">
        {groups.map((g) => (
          <a key={g.title} href={`#${slug(g.title)}`} className="sb-focus rounded-full border border-line bg-surface px-3 py-1 text-[13.5px] text-ink-2 hover:text-ink">
            {g.title}
          </a>
        ))}
      </nav>
      {groups.map((g) => (
        <section key={g.title} id={slug(g.title)} className="mt-10 scroll-mt-24">
          <h2 className="mb-3 text-[1.2rem] font-semibold text-ink">{g.title}</h2>
          <dl className="divide-y divide-[var(--border)] rounded-xl border border-line bg-surface">
            {g.ids
              .filter((id) => GLOSSARY[id])
              .map((id) => {
                const e = GLOSSARY[id];
                return (
                  <div key={id} id={`term-${id}`} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[190px_1fr] sm:gap-5">
                    <dt className="font-semibold text-ink">{e.term}</dt>
                    <dd className="text-[15px] leading-snug text-ink-2">
                      {e.def}
                      {(e.where || used[id]) && (
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink-3">
                          {e.where && <span>Course: {e.where}</span>}
                          {used[id]?.map((u) => (
                            <Link key={u.href} href={u.href} className="sb-focus rounded text-accent hover:underline">
                              {u.title}
                            </Link>
                          ))}
                        </div>
                      )}
                    </dd>
                  </div>
                );
              })}
          </dl>
        </section>
      ))}
    </main>
  );
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
