"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { neighbours, notebook, notebookPages, pageFor, pageNumber } from "@/lib/course";
import { useLecture } from "./LectureMode";
import { resetPredictions } from "@/lib/state/predictions";
import { SceneListCtx } from "./Scene";
import { resetGuides } from "./Guide";

/**
 * The layout of an exploration: on the left (wide screens) the explorations of its notebook, the open one with its
 * scenes; the content column on the right, with a breadcrumb on top and the neighbouring explorations at the end.
 */
export function PageShell({
  scenes,
  predictionPrefix,
  children,
}: {
  scenes: { id: string; title: string }[];
  predictionPrefix: string;
  children: React.ReactNode;
}) {
  const { current, goTo, present } = useLecture();
  const path = usePathname();
  const lesson = pageFor(path);
  const nb = lesson ? notebook(lesson.notebook) : undefined;
  const siblings = lesson ? notebookPages(lesson.notebook) : [];
  const { prev, next } = lesson ? neighbours(lesson) : {};

  // remember where the student is, for "Continue where you left off" on the landing page
  useEffect(() => {
    const i = scenes.findIndex((s) => s.id === current);
    if (!lesson || i < 0) return;
    try {
      localStorage.setItem(
        "sbl:last",
        JSON.stringify({ href: lesson.href, page: lesson.title, scene: scenes[i].title, id: scenes[i].id, n: i + 1, total: scenes.length }),
      );
    } catch {
      /* private mode */
    }
  }, [lesson, current, scenes]);

  return (
    <div className="mx-auto flex max-w-[1280px] gap-10 px-6">
      <aside className="hide-in-lecture sticky top-14 hidden h-[calc(100vh-56px)] w-[230px] shrink-0 overflow-y-auto py-8 lg:block">
        <nav aria-label="Explorations of this notebook" className="text-[14px]">
          {nb && (
            <Link href={`/nb${nb.n}/`} className="sb-focus mb-3 block rounded px-1 leading-snug">
              <span className="block font-mono text-[12px] text-ink-3">Notebook {nb.n}</span>
              <span className="block font-semibold text-ink">{nb.title}</span>
            </Link>
          )}
          <ul className="space-y-1" style={{ listStyle: "none", padding: 0 }}>
            {siblings
              .filter((p) => p.status !== "planned")
              .map((p) => {
                const isOpen = p === lesson;
                return (
                  <li key={p.title}>
                    {isOpen ? (
                      <div className="rounded-lg bg-surface-2 px-2.5 py-2">
                        <div className="leading-snug font-medium text-ink">
                          <span className="mr-1 font-mono text-[12px] text-ink-3">{pageNumber(p)}</span>
                          {p.title}
                        </div>
                        <div className="mt-2 mb-1 text-[11.5px] font-medium uppercase tracking-wider text-ink-3">On this page</div>
                        <ol className="space-y-0.5 border-l border-line" style={{ listStyle: "none", padding: 0, margin: 0 }}>
                          {scenes.map((s, i) => {
                            const active = current === s.id;
                            return (
                              <li key={s.id}>
                                <button
                                  onClick={() => goTo(s.id)}
                                  className={`sb-focus -ml-px block w-full border-l-2 py-1 pr-1 pl-3 text-left text-[13.5px] leading-snug transition-colors ${
                                    active ? "border-accent font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"
                                  }`}
                                >
                                  <span className="mr-1.5 font-mono text-[11.5px] text-ink-3">{i + 1}</span>
                                  {s.title}
                                </button>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    ) : p.status === "external" ? (
                      <a href={p.href} target="_blank" rel="noreferrer" className="sb-focus block rounded-lg px-2.5 py-1.5 leading-snug text-ink-2 hover:text-ink">
                        <span className="mr-1 font-mono text-[12px] text-ink-3">{pageNumber(p)}</span>
                        {p.title} ↗
                      </a>
                    ) : (
                      <Link href={p.href} className="sb-focus block rounded-lg px-2.5 py-1.5 leading-snug text-ink-2 hover:text-ink">
                        <span className="mr-1 font-mono text-[12px] text-ink-3">{pageNumber(p)}</span>
                        {p.title}
                      </Link>
                    )}
                  </li>
                );
              })}
          </ul>
          <div className="mt-6 space-y-2 px-2.5 text-[13px] text-ink-3">
            <p>
              Press <kbd className="rounded border border-line px-1 font-mono text-[11px]">P</kbd> for lecture mode.
            </p>
            <button
              onClick={() => {
                resetPredictions(predictionPrefix);
                resetGuides(predictionPrefix);
              }}
              className="sb-focus underline underline-offset-2 hover:text-ink-2"
            >
              Start this page over
            </button>
          </div>
        </nav>
      </aside>
      <main className={`min-w-0 flex-1 py-8 ${present ? "mx-auto max-w-[1100px]" : ""}`}>
        {lesson && nb && (
          <div className="hide-in-lecture mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-ink-3">
            <Link href="/" className="sb-focus rounded hover:text-ink">
              Notebooks
            </Link>
            <span aria-hidden>›</span>
            <Link href={`/nb${nb.n}/`} className="sb-focus rounded hover:text-ink">
              Notebook {nb.n}
            </Link>
            <span aria-hidden>›</span>
            <span className="text-ink-2">
              {pageNumber(lesson)} {lesson.short}
            </span>
          </div>
        )}
        <SceneListCtx.Provider value={scenes}>{children}</SceneListCtx.Provider>
        {(prev || next) && (
          <nav className="hide-in-lecture mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2" aria-label="Other explorations">
            {prev ? (
              <Link href={prev.href} className="sb-focus rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-[var(--axis)]">
                <div className="text-[12.5px] text-ink-3">← Previous exploration</div>
                <div className="mt-0.5 font-medium leading-snug text-ink">{prev.title}</div>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={next.href} className="sb-focus rounded-xl border border-line bg-surface px-4 py-3 text-right transition-colors hover:border-[var(--axis)]">
                <div className="text-[12.5px] text-ink-3">Next exploration →</div>
                <div className="mt-0.5 font-medium leading-snug text-ink">{next.title}</div>
              </Link>
            )}
          </nav>
        )}
      </main>
    </div>
  );
}

/** The closing block of a page: questions to answer in the notebook. */
export function ExplainIt({ notebook, questions }: { notebook: string; questions: React.ReactNode[] }) {
  return (
    <section className="scene not-prose mt-4 rounded-2xl border border-line bg-surface p-6" id="explain">
      <div className="mb-1 text-[12.5px] font-semibold uppercase tracking-wider text-accent">Explain it</div>
      <h2 className="mb-1 text-[1.4rem] font-semibold tracking-tight text-ink">In your own words, in {notebook}</h2>
      <p className="mb-4 text-[15px] text-ink-2">
        Add a markdown cell below the matching section of the notebook and answer briefly. If you can explain it, you
        have understood it.
      </p>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={i} className="flex gap-3 text-[16px] leading-snug text-ink">
            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 font-mono text-[12px] text-ink-2">
              {i + 1}
            </span>
            <div>{q}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}
