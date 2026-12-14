"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { guidesDone } from "./Guide";

/** Progress lives in localStorage: subscribe to changes from other tabs and from this page. */
function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("focus", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("focus", cb);
  };
}

/** "3 of 5 scenes done" with a thin bar, from the stored guided steps. */
export function LessonProgress({ guides }: { guides: string[] }) {
  const done = useSyncExternalStore(subscribe, () => guidesDone(guides), () => -1);
  if (done < 0) return <span className="h-[18px]" />;
  const total = guides.length;
  return (
    <span className="flex items-center gap-2 text-[12.5px] tabular-nums text-ink-3">
      <span className="relative h-1.5 w-20 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(done / total) * 100}%`, background: done === total ? "var(--good-mark)" : "var(--accent)" }} />
      </span>
      {done === 0 ? "not started" : done === total ? "done" : `${done} of ${total} scenes`}
    </span>
  );
}

type Last = { href: string; page: string; scene: string; id: string; n: number; total: number };

function readLast(): string | null {
  try {
    return localStorage.getItem("sbl:last");
  } catch {
    return null;
  }
}

/** One quiet line: "Continue where you left off: <page>, scene n →". Nothing if the student hasn't begun. */
export function ContinueLine() {
  const raw = useSyncExternalStore(subscribe, readLast, () => null);
  let last: Last | null = null;
  try {
    last = raw ? (JSON.parse(raw) as Last) : null;
  } catch {
    last = null;
  }
  if (!last) return null;
  return (
    <Link
      href={`${last.href}#${last.id}`}
      className="sb-focus group mt-5 inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[14px] text-ink-2 transition-colors hover:border-[var(--axis)]"
    >
      <span className="shrink-0 text-ink-3">Continue where you left off:</span>
      <span className="truncate font-medium text-ink">{last.page}</span>
      <span className="hidden shrink-0 text-ink-3 sm:inline">· scene {Math.min(last.n, last.total)}</span>
      <span className="shrink-0 text-accent transition-transform group-hover:translate-x-0.5" aria-hidden>
        →
      </span>
    </Link>
  );
}
