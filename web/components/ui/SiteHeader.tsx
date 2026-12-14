"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { COURSE, RELEASED, pageFor } from "@/lib/course";
import { setTheme, useTheme } from "@/lib/theme";
import { useLecture } from "./LectureMode";

/** One sticky bar: the site name on the left; notebooks (a menu), glossary, instructors, StudOn and the toggles on the right. */
export function SiteHeader() {
  const path = usePathname() ?? "/";
  const theme = useTheme();
  const { present, setPresent, scenes, current } = useLecture();
  const lesson = pageFor(path);
  const nbMatch = path.match(/^\/nb(\d+)\//);
  const activeNb = lesson?.notebook ?? (nbMatch ? Number(nbMatch[1]) : undefined);
  const i = current ? scenes.indexOf(current) : -1;
  const sceneCount = scenes.filter((s) => s !== "explain").length;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur supports-[backdrop-filter]:bg-page/80">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-6">
        <Link href="/" className="sb-focus flex shrink-0 items-center gap-2.5 rounded-md text-ink" aria-label="StoryBox Lab, home">
          <Logo />
          <span className="flex flex-col leading-tight">
            <span className="text-[15.5px] font-semibold tracking-tight">StoryBox Lab</span>
            <span className="hidden text-[11.5px] text-ink-3 sm:block">{COURSE.name} · FAU</span>
          </span>
        </Link>

        <nav className="ml-auto hidden items-center gap-0.5 text-[14px] md:flex" aria-label="Site">
          <NotebooksMenu activeNb={activeNb} />
          <SiteLink href="/glossary/" active={path.startsWith("/glossary")}>
            Glossary
          </SiteLink>
          <SiteLink href="/instructors/" active={path.startsWith("/instructors")}>
            For instructors
          </SiteLink>
          <a href={COURSE.studon} target="_blank" rel="noreferrer" className="sb-focus rounded-md px-3 py-1.5 text-ink-2 transition-colors hover:text-ink">
            StudOn <span className="text-ink-3">↗</span>
          </a>
        </nav>

        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <span className="mx-2 hidden h-5 w-px bg-line md:block" aria-hidden />
          {present && sceneCount > 0 && i >= 0 && (
            <span className="mr-1 hidden text-[13px] tabular-nums text-ink-2 lg:inline">
              {i < sceneCount ? `Scene ${i + 1} of ${sceneCount}` : "Explain it"}
              <span className="ml-2 text-ink-3">
                keys <kbd className="rounded border border-line bg-surface px-1 font-mono text-[11px]">←</kbd>{" "}
                <kbd className="rounded border border-line bg-surface px-1 font-mono text-[11px]">→</kbd>
              </span>
            </span>
          )}
          {scenes.length > 0 && (
            <button
              onClick={() => setPresent(!present)}
              className={`sb-focus hidden rounded-md border px-3 py-1.5 text-[13.5px] transition-colors md:inline-block ${
                present ? "border-accent bg-accent text-white" : "border-line text-ink-2 hover:text-ink"
              }`}
              title="Lecture mode: one scene at a time, large. Keyboard: P, ←/→, Esc"
            >
              {present ? "Exit lecture mode" : "Lecture mode"}
            </button>
          )}
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="sb-focus inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
          <MobileMenu path={path} activeNb={activeNb} />
        </div>
      </div>
    </header>
  );
}

/** Close a popover on a click outside it or on Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function NotebookList({ activeNb, onPick }: { activeNb?: number; onPick: () => void }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
      {RELEASED.map((nb) => {
        const active = activeNb === nb.n;
        return (
          <li key={nb.n}>
            <Link
              href={`/nb${nb.n}/`}
              onClick={onPick}
              aria-current={active ? "page" : undefined}
              className={`sb-focus flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${active ? "bg-surface-2" : "hover:bg-surface-2"}`}
            >
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-2 font-mono text-[13px] font-semibold text-ink-2">
                {nb.n}
              </span>
              <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">{nb.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NotebooksMenu({ activeNb }: { activeNb?: number }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className={`sb-focus inline-flex items-center gap-1 rounded-md px-3 py-1.5 transition-colors ${
          open || activeNb ? "text-ink" : "text-ink-2 hover:text-ink"
        } ${activeNb && !open ? "bg-surface-2" : ""}`}
      >
        Notebooks
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-2 w-[340px] rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          <NotebookList activeNb={activeNb} onPick={close} />
          <Link href="/" onClick={close} className="sb-focus mt-1 block rounded-lg border-t border-line px-2.5 pt-2.5 pb-1.5 text-[13px] text-ink-3 hover:text-ink">
            All notebooks →
          </Link>
        </div>
      )}
    </div>
  );
}

function MobileMenu({ path, activeNb }: { path: string; activeNb?: number }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss(open, close);
  return (
    <div ref={ref} className="md:hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close menu" : "Open menu"}
        className="sb-focus inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <div className="absolute inset-x-0 top-full border-b border-line bg-surface px-3 pt-3 pb-4 shadow-lg">
          <div className="mb-1 px-2.5 text-[11.5px] font-medium uppercase tracking-wider text-ink-3">Notebooks</div>
          <NotebookList activeNb={activeNb} onPick={close} />
          <div className="mt-3 grid gap-0.5 border-t border-line pt-3 text-[14.5px]">
            <Link href="/glossary/" onClick={close} className={`sb-focus rounded-lg px-2.5 py-2 ${path.startsWith("/glossary") ? "bg-surface-2 text-ink" : "text-ink-2"}`}>
              Glossary
            </Link>
            <Link href="/instructors/" onClick={close} className={`sb-focus rounded-lg px-2.5 py-2 ${path.startsWith("/instructors") ? "bg-surface-2 text-ink" : "text-ink-2"}`}>
              For instructors
            </Link>
            <a href={COURSE.studon} target="_blank" rel="noreferrer" className="sb-focus rounded-lg px-2.5 py-2 text-ink-2">
              StudOn ↗
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

function SiteLink({ href, active, children }: { href: string; active?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={`sb-focus shrink-0 rounded-md px-3 py-1.5 transition-colors ${active ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink"}`}>
      {children}
    </Link>
  );
}

function Logo() {
  // a query arrow and a key arrow on a unit circle: the RoPE picture in miniature
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
      <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill="var(--surface)" stroke="var(--border)" />
      <circle cx="12" cy="12" r="7.5" fill="none" stroke="var(--axis)" strokeWidth="1.3" />
      <line x1="12" y1="12" x2="18" y2="8.2" stroke="var(--q)" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="12" y1="12" x2="14.2" y2="5.2" stroke="var(--k)" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="12" cy="12" r="1.5" fill="var(--ink)" />
    </svg>
  );
}

function Moon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

function Sun() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
