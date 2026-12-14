"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScene } from "./Scene";

/**
 * Guided steps ("Try this"): one action per step, in order. A widget reports what the student does
 * (`report({ type: "m", m, score })`); the current step checks the event, and when it is satisfied the step is
 * ticked and its observation appears, written with the student's own numbers. Controls of later steps stay hidden
 * until their step (progressive disclosure); "skip to free play" shows everything.
 *
 * Steps are defined next to their widget (they contain functions, which cannot come from the server-rendered MDX).
 */

export type GuideEvent = { type: string } & Record<string, unknown>;

export type Step = {
  id: string;
  /** the instruction, imperative, one action */
  do: React.ReactNode;
  /** the control to highlight while this step is current */
  target?: string;
  /** controls that appear from this step on (controls no step mentions are always visible) */
  reveals?: string[];
  /** is the step done? `since` holds the events since the step became current (including e) */
  check: (e: GuideEvent, since: GuideEvent[]) => boolean;
  /** what the student should see now, from the event that completed the step (e.since: the events of the step) */
  observe?: (e: GuideEvent) => React.ReactNode;
};

type Stored = { done: GuideEvent[]; free: boolean; n?: number };
const KEY = (id: string) => `sbl:guide:${id}`;
const RESET_EVENT = "sbl:guides-reset";

export function resetGuides(prefix: string) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY(prefix)))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(RESET_EVENT));
}

export type Guide = {
  steps: Step[];
  done: GuideEvent[];
  current: number;
  free: boolean;
  complete: boolean;
  report: (e: GuideEvent) => void;
  visible: (control: string) => boolean;
  isTarget: (control: string) => boolean;
  skip: () => void;
  restart: () => void;
};

export function useGuide(id: string, steps: Step[]): Guide {
  const [state, setState] = useState<Stored>({ done: [], free: false });
  const stateRef = useRef(state);
  const since = useRef<GuideEvent[]>([]);
  const { setGuide } = useScene();

  const save = useCallback(
    (s: Stored) => {
      stateRef.current = s;
      setState(s);
      try {
        localStorage.setItem(KEY(id), JSON.stringify({ ...s, n: steps.length }));
      } catch {
        /* private mode */
      }
    },
    [id, steps.length],
  );

  // the stored progress (localStorage is only readable in the browser, after hydration)
  useEffect(() => {
    const load = () => {
      let s: Stored = { done: [], free: false };
      try {
        const raw = localStorage.getItem(KEY(id));
        if (raw) s = JSON.parse(raw) as Stored;
      } catch {
        /* ignore */
      }
      stateRef.current = s;
      since.current = [];
      setState(s); // localStorage is only readable in the browser: loaded after hydration
    };
    load();
    window.addEventListener(RESET_EVENT, load);
    return () => window.removeEventListener(RESET_EVENT, load);
  }, [id]);

  const complete = state.done.length >= steps.length;
  useEffect(() => {
    setGuide(true, complete || state.free);
  }, [complete, state.free, setGuide]);

  const report = useCallback(
    (e: GuideEvent) => {
      const s = stateRef.current;
      if (s.done.length >= steps.length) return;
      const step = steps[s.done.length];
      since.current = [...since.current, e];
      if (step.check(e, since.current)) {
        // keep the events of the step with it, so that its observation can refer to them
        const entry: GuideEvent = { ...e, since: since.current.slice(-30) };
        since.current = [];
        save({ ...s, done: [...s.done, entry] });
      }
    },
    [steps, save],
  );

  const controlsNamed = useMemo(() => new Set(steps.flatMap((s) => s.reveals ?? [])), [steps]);
  const current = state.done.length;

  const visible = useCallback(
    (control: string) =>
      state.free || complete || !controlsNamed.has(control) || steps.slice(0, current + 1).some((s) => s.reveals?.includes(control)),
    [state.free, complete, controlsNamed, steps, current],
  );
  const isTarget = useCallback(
    (control: string) => !state.free && !complete && steps[current]?.target === control,
    [state.free, complete, steps, current],
  );

  return {
    steps,
    done: state.done,
    current,
    free: state.free,
    complete,
    report,
    visible,
    isTarget,
    skip: () => save({ ...stateRef.current, free: true }),
    restart: () => {
      since.current = [];
      save({ done: [], free: false });
    },
  };
}

/** Wraps a control: hidden until its step, highlighted while its step is current. */
export function GuideTarget({
  guide,
  id,
  children,
  block = false,
  className = "",
}: {
  guide: Guide;
  id: string;
  children: React.ReactNode;
  block?: boolean;
  className?: string;
}) {
  if (!guide.visible(id)) return null;
  const on = guide.isTarget(id);
  return (
    <motion.div
      data-guide-target={id}
      data-guide-current={on ? "true" : undefined}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`${block ? "block" : "inline-block"} rounded-lg ${on ? "guide-ring" : ""} ${className}`}
    >
      {children}
    </motion.div>
  );
}

/** The "Try this" panel: the steps, ticked as they are done, with their observations. */
export function TryThis({ guide }: { guide: Guide }) {
  const { steps, done, current, free, complete } = guide;
  return (
    <aside className="rounded-2xl border border-line bg-surface p-4" aria-label="Try this: guided steps">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <div className="text-[13px] font-semibold uppercase tracking-wider text-accent">Try this</div>
        <div className="font-mono text-[12px] tabular-nums text-ink-3">
          {Math.min(done.length, steps.length)} / {steps.length}
        </div>
      </div>
      <ol className="space-y-2.5" style={{ listStyle: "none", padding: 0, margin: 0, maxWidth: "none" }}>
        {steps.map((s, i) => {
          const isDone = i < done.length;
          const isCurrent = i === current && !complete && !free;
          return (
            <li key={s.id} className={`rounded-xl px-3 py-2.5 transition-colors ${isCurrent ? "bg-[var(--q-soft)]" : ""}`} aria-current={isCurrent ? "step" : undefined}>
              <div className="flex gap-2.5">
                <span
                  className="mt-[1px] inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                  style={
                    isDone
                      ? { background: "var(--good-mark)", color: "#fff" }
                      : isCurrent
                        ? { background: "var(--accent)", color: "#fff" }
                        : { background: "var(--surface-2)", color: "var(--ink-3)" }
                  }
                  aria-hidden
                >
                  {isDone ? "✓" : i + 1}
                </span>
                <div className={`min-w-0 text-[15px] leading-snug ${isCurrent ? "font-medium text-ink" : isDone ? "text-ink-2" : "text-ink-3"}`}>{s.do}</div>
              </div>
              <AnimatePresence>
                {isDone && s.observe && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="mt-2 ml-[32px] overflow-hidden rounded-lg border-l-2 py-0.5 pl-3 text-[14.5px] leading-snug text-ink"
                    style={{ borderColor: "var(--good-mark)" }}
                  >
                    {s.observe(done[i])}
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 border-t border-line pt-3 text-[13px] text-ink-3">
        {complete ? (
          <div className="flex items-center justify-between gap-2">
            <span>All done. Everything is unlocked: play freely.</span>
            <button onClick={guide.restart} className="sb-focus underline underline-offset-2 hover:text-ink-2">
              start over
            </button>
          </div>
        ) : free ? (
          <div className="flex items-center justify-between gap-2">
            <span>Free play: all controls are shown.</span>
            <button onClick={guide.restart} className="sb-focus underline underline-offset-2 hover:text-ink-2">
              back to the steps
            </button>
          </div>
        ) : (
          <button onClick={guide.skip} className="sb-focus underline underline-offset-2 hover:text-ink-2">
            Skip the steps: show all controls
          </button>
        )}
      </div>
    </aside>
  );
}

/** Widget and steps side by side when there is room (container query), steps on top otherwise. */
export function GuidedLayout({ guide, children }: { guide: Guide; children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-4 @[880px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="order-2 min-w-0 @[880px]:order-1">{children}</div>
        <div className="order-1 @[880px]:sticky @[880px]:top-[72px] @[880px]:order-2 @[880px]:self-start">
          <TryThis guide={guide} />
        </div>
      </div>
    </div>
  );
}

/** "How to read this figure": a row of symbols with labels. */
export function ReadKey({ items }: { items: { sym: React.ReactNode; label: React.ReactNode }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 rounded-lg bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
      <span className="font-medium text-ink-3">How to read this:</span>
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {it.sym}
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Small symbols for ReadKey. */
export const Sym = {
  arrow: (color: string, dashed = false) => (
    <svg width="26" height="10" aria-hidden>
      <line x1="1" y1="5" x2="19" y2="5" stroke={color} strokeWidth="2.4" strokeDasharray={dashed ? "4 3" : undefined} opacity={dashed ? 0.5 : 1} />
      <polygon points="25,5 18,1.5 18,8.5" fill={color} opacity={dashed ? 0.5 : 1} />
    </svg>
  ),
  arc: (color: string) => (
    <svg width="18" height="12" aria-hidden>
      <path d="M2 11 A9 9 0 0 1 16 4" fill="none" stroke={color} strokeWidth="1.6" />
    </svg>
  ),
  wedge: () => (
    <svg width="16" height="14" aria-hidden>
      <path d="M2 12 L15 12 A13 13 0 0 0 11 3 Z" fill="var(--ink)" opacity="0.15" />
    </svg>
  ),
  box: (bg: string, border = "transparent") => (
    <span className="inline-block h-3 w-4 rounded-[3px]" style={{ background: bg, border: `1.5px solid ${border}` }} aria-hidden />
  ),
};

/** How many of these guided scenes are finished (all steps done, or skipped to free play). Browser only. */
export function guidesDone(ids: string[]): number {
  let n = 0;
  for (const id of ids) {
    try {
      const raw = localStorage.getItem(KEY(id));
      if (!raw) continue;
      const s = JSON.parse(raw) as Stored;
      if (s.free || (s.n != null && s.done.length >= s.n)) n++;
    } catch {
      /* ignore */
    }
  }
  return n;
}
