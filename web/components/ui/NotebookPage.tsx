import Link from "next/link";
import { notebook, notebookPages, pageNumber, type LabPage } from "@/lib/course";
import { LessonProgress } from "./Progress";

/** A notebook's page: its title, what it covers, and its explorations as cards. */
export function NotebookPage({ n }: { n: number }) {
  const nb = notebook(n)!;
  const pages = notebookPages(n);
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-8 pb-8">
      <div className="mb-6 flex items-center gap-2 text-[13.5px] text-ink-3">
        <Link href="/" className="sb-focus rounded hover:text-ink">
          Notebooks
        </Link>
        <span aria-hidden>›</span>
        <span className="text-ink-2">Notebook {nb.n}</span>
      </div>
      <div className="font-mono text-[13px] text-ink-3">Notebook {nb.n}</div>
      <h1 className="mt-1 text-[2.1rem] font-bold leading-tight tracking-tight text-ink">{nb.title}</h1>
      {nb.summary && <p className="mt-3 max-w-[64ch] text-[1.08rem] leading-relaxed text-ink-2">{nb.summary}</p>}

      <h2 className="mt-10 mb-4 text-[13px] font-semibold uppercase tracking-wider text-ink-3">Explorations</h2>
      {pages.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" style={{ listStyle: "none", padding: 0 }}>
          {pages.map((p) => (
            <li key={p.title} className="flex">
              <ExplorationCard p={p} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-ink-3">No explorations for this notebook yet.</p>
      )}
      <p className="mt-8 max-w-[75ch] text-[14px] text-ink-3">
        Each exploration goes with the notebook sections shown on its card. Work through the notebook as usual and open the exploration when you reach
        those sections, or afterwards to check your understanding.
      </p>
    </main>
  );
}

export function ExplorationCard({ p }: { p: LabPage }) {
  const body = (
    <>
      <div className="font-mono text-[13px] tabular-nums text-ink-3">{pageNumber(p)}</div>
      <div className={`mt-2 text-[18px] font-semibold leading-snug ${p.status === "planned" ? "text-ink-3" : "text-ink"}`}>
        {p.title}
        {p.status === "external" && <span className="ml-1.5 text-ink-3">↗</span>}
      </div>
      <div className="mt-2 pb-5 text-[14.5px] leading-snug text-ink-2">{p.topic}</div>
      <div className="mt-auto border-t border-line pt-3 text-[13px] text-ink-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>{p.sections}</span>
          <span>about {p.minutes} min</span>
          {p.status === "planned" && <span className="rounded-full border border-line px-2 py-0.5 text-[12px]">planned</span>}
          {p.status === "external" && <span>external site</span>}
        </div>
        {p.status === "available" && p.guides && (
          <div className="mt-2">
            <LessonProgress guides={p.guides} />
          </div>
        )}
      </div>
    </>
  );
  const cls = "flex w-full sm:min-h-[220px] flex-col rounded-2xl border border-line bg-surface p-5";
  if (p.status === "planned") return <div className={`${cls} border-dashed bg-transparent`}>{body}</div>;
  if (p.status === "external")
    return (
      <a href={p.href} target="_blank" rel="noreferrer" className={`${cls} sb-focus transition-colors hover:border-[var(--axis)]`}>
        {body}
      </a>
    );
  return (
    <Link href={p.href} className={`${cls} sb-focus transition-colors hover:border-[var(--axis)]`}>
      {body}
    </Link>
  );
}
