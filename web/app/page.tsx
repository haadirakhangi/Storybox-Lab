import Link from "next/link";
import { ContinueLine } from "@/components/ui/Progress";
import { COURSE, RELEASED, notebookPages, pageNumber, type LabPage, type Notebook } from "@/lib/course";

export default function Home() {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-8">
      <div className="text-[13px] font-medium tracking-wide text-ink-3">
        {COURSE.name} · {COURSE.university} · {COURSE.semester}
      </div>
      <h1 className="mt-2 text-[2.4rem] font-bold leading-[1.1] tracking-tight text-ink">StoryBox Lab</h1>
      <p className="mt-3 max-w-[62ch] text-[1.1rem] leading-relaxed text-ink-2">
        Interactive pages for the StoryBox notebooks. Each page covers one topic from a notebook, such as RoPE or sampling, and is meant to be used
        alongside it.
      </p>
      <ContinueLine />

      <h2 className="mt-12 mb-4 text-[13px] font-semibold uppercase tracking-wider text-ink-3">Notebooks</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" style={{ listStyle: "none", padding: 0 }}>
        {RELEASED.map((nb) => (
          <li key={nb.n} className="flex">
            <NotebookCard nb={nb} />
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[14px] text-ink-3">Further notebooks appear here as they are released during the semester.</p>
    </main>
  );
}

/**
 * A tall card: number, title and summary, then the notebook's explorations. The whole card links to the notebook (a
 * stretched link on the title); the explorations are their own links on top of it.
 */
function NotebookCard({ nb }: { nb: Notebook }) {
  const pages = notebookPages(nb.n);
  return (
    <article className="group relative flex w-full lg:min-h-[300px] flex-col rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-[var(--axis)]">
      <div className="font-mono text-[2rem] font-semibold leading-none tabular-nums text-ink-3">{String(nb.n).padStart(2, "0")}</div>
      <h3 className="mt-4 text-[18px] font-semibold leading-snug text-ink">
        <Link href={`/nb${nb.n}/`} className="sb-focus rounded after:absolute after:inset-0 after:rounded-2xl after:content-['']">
          {nb.title}
        </Link>
      </h3>
      <p className="mt-2 text-[14.5px] leading-snug text-ink-2">{nb.summary}</p>

      <div className="mt-auto pt-5">
        {pages.length === 0 ? (
          <div className="border-t border-line pt-3 text-[13px] text-ink-3">No explorations yet</div>
        ) : (
          <ul className="border-t border-line pt-2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {pages.map((p) => (
              <li key={p.title}>
                <ExplorationLine p={p} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function ExplorationLine({ p }: { p: LabPage }) {
  const label = (
    <>
      <span className="w-7 shrink-0 font-mono text-[12px] tabular-nums text-ink-3">{pageNumber(p)}</span>
      <span className="min-w-0 flex-1 truncate">{p.short}</span>
    </>
  );
  // planned rows stay under the card's stretched link, so a click on them opens the notebook
  const row = "-mx-2 flex items-center gap-1 rounded-md px-2 py-1.5 text-[13.5px]";
  if (p.status === "planned")
    return (
      <div className={`${row} text-ink-3`}>
        {label}
        <span className="shrink-0 text-[11.5px]">planned</span>
      </div>
    );
  if (p.status === "external")
    return (
      <a href={p.href} target="_blank" rel="noreferrer" className={`${row} sb-focus relative z-10 text-ink-2 hover:bg-surface-2 hover:text-ink`}>
        {label}
        <span className="shrink-0 text-ink-3" aria-label="external site">
          ↗
        </span>
      </a>
    );
  return (
    <Link href={p.href} className={`${row} sb-focus relative z-10 text-ink-2 hover:bg-surface-2 hover:text-ink`}>
      {label}
      <span className="shrink-0 text-ink-3" aria-hidden>
        →
      </span>
    </Link>
  );
}
