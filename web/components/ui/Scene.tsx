"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";
import { usePrediction, type Prediction } from "@/lib/state/predictions";
import { useLecture } from "./LectureMode";

const noSubscribe = () => () => {};

/**
 * A scene: one idea, in the order predict -> explore -> notice. Scenes are the steps of lecture mode.
 *
 *   <Scene id="shift" n={2} title="One pair, one clock">
 *     prose ...
 *     <Predict id="rope-shift" question="..." options={[...]} answer={2}>
 *       <Widget />
 *     </Predict>
 *     <Notice> what to notice ... </Notice>
 *   </Scene>
 */

type PredictInfo = { options: string[]; answer: number; prediction: Prediction | null };
type SceneCtx = {
  predict: PredictInfo | null;
  setPredict: (p: PredictInfo) => void;
  /** the guided steps of this scene are done (or skipped): the takeaway shows */
  guideDone: boolean;
  hasGuide: boolean;
  setGuide: (has: boolean, done: boolean) => void;
};
const Ctx = createContext<SceneCtx>({ predict: null, setPredict: () => {}, guideDone: false, hasGuide: false, setGuide: () => {} });

export function Scene({
  id,
  n,
  title,
  kicker,
  minutes,
  children,
}: {
  id: string;
  n: number;
  title: string;
  kicker?: string;
  minutes?: number;
  children: React.ReactNode;
}) {
  const [predict, setPredict] = useState<PredictInfo | null>(null);
  const [guide, setGuideState] = useState({ has: false, done: false });
  const setGuide = useCallback((has: boolean, done: boolean) => setGuideState((g) => (g.has === has && g.done === done ? g : { has, done })), []);
  const list = useSceneList();
  const total = list.filter((s) => s.id !== "explain").length;
  return (
    <Ctx.Provider value={{ predict, setPredict, guideDone: guide.done, hasGuide: guide.has, setGuide }}>
      <section id={id} className="scene scroll-mt-20 border-t border-line pt-10 pb-10 first:border-t-0" aria-labelledby={`${id}-title`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-[13px] tabular-nums text-ink-3">
            Scene {n}
            {total ? ` of ${total}` : ""}
          </span>
          {kicker && <span className="text-[13px] font-medium uppercase tracking-wider text-ink-3">· {kicker}</span>}
          {minutes && <span className="text-[13px] text-ink-3">· about {minutes} min</span>}
        </div>
        <h2 id={`${id}-title`} className="mb-4 text-[1.75rem] font-semibold leading-tight tracking-tight text-ink">
          {title}
        </h2>
        <div className="scene-body prose-sb">{children}</div>
        <SceneFooter id={id} />
      </section>
    </Ctx.Provider>
  );
}

/** The list of scenes of the page (from PageShell), for "Scene 2 of 5" and "Next". */
export const SceneListCtx = createContext<{ id: string; title: string }[]>([]);
export function useSceneList() {
  return useContext(SceneListCtx);
}

function SceneFooter({ id }: { id: string }) {
  const list = useSceneList();
  const { goTo } = useLecture();
  const i = list.findIndex((s) => s.id === id);
  const next = i >= 0 ? list[i + 1] : undefined;
  if (!next) return null;
  return (
    <div className="hide-in-lecture not-prose mt-8 flex justify-end">
      <button
        onClick={() => goTo(next.id)}
        className="sb-focus group inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-[15px] text-ink transition-colors hover:border-[var(--axis)]"
      >
        <span className="text-ink-3">Next:</span>
        <span className="font-medium">{next.title}</span>
        <span className="transition-transform group-hover:translate-x-0.5" aria-hidden>
          →
        </span>
      </button>
    </div>
  );
}

export function useScene() {
  return useContext(Ctx);
}

const LETTERS = ["A", "B", "C", "D", "E"];

/**
 * A prediction card. The widget below it stays dimmed until the student has predicted (or skipped): committing to
 * an answer first is what makes the exploration informative. The answer is only revealed in <Notice>.
 */
export function Predict({
  id,
  question,
  options,
  answer,
  children,
}: {
  id: string;
  question: React.ReactNode;
  options: string[];
  answer: number;
  children: React.ReactNode;
}) {
  const [prediction, setPrediction] = usePrediction(id);
  const { setPredict } = useScene();
  // widgets render on the client only: their geometry comes from floating-point trig, whose last digits may differ
  // between the build machine and the browser (which would be a hydration mismatch)
  const mounted = useSyncExternalStore(noSubscribe, () => true, () => false);
  const done = prediction !== null;
  const optionsKey = options.join("\u0000");

  // tell the scene (for <Notice>)
  useEffect(() => {
    setPredict({ options: optionsKey.split("\u0000"), answer, prediction });
  }, [optionsKey, answer, prediction, setPredict]);

  return (
    <div className="not-prose my-6">
      <div
        className="rounded-xl border px-5 py-4"
        style={{ borderColor: "color-mix(in srgb, var(--predict) 35%, transparent)", background: "var(--predict-soft)" }}
      >
        <div className="mb-1 flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-wider" style={{ color: "var(--predict)" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01" />
          </svg>
          Predict first · a quick guess before you try it
        </div>
        <div className="text-[16.5px] font-medium leading-snug text-ink">{question}</div>
        {!done ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {options.map((o, i) => (
              <button
                key={i}
                data-predict-option={i}
                onClick={() => setPrediction({ choice: i, skipped: false })}
                className="sb-focus inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-left text-[15px] text-ink transition-colors hover:border-[var(--predict)]"
              >
                <span className="font-mono text-[12px] text-ink-3">{LETTERS[i]}</span>
                {o}
              </button>
            ))}
            <button
              onClick={() => setPrediction({ choice: null, skipped: true })}
              className="sb-focus rounded-lg px-3 py-2 text-[14px] text-ink-3 hover:text-ink-2"
            >
              Skip
            </button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px] text-ink-2">
            {prediction.skipped ? (
              <span>Skipped.</span>
            ) : (
              <span>
                Your prediction: <span className="font-mono text-[12px] text-ink-3">{LETTERS[prediction.choice!]}</span>{" "}
                <span className="font-medium text-ink">{options[prediction.choice!]}</span>
              </span>
            )}
            <span className="text-ink-3">Now follow the steps below. The answer comes at the end.</span>
            <button onClick={() => setPrediction(null)} className="sb-focus text-[13px] text-ink-3 underline underline-offset-2 hover:text-ink-2">
              change
            </button>
          </div>
        )}
      </div>
      <div className="relative mt-4">
        <div
          className="transition-[opacity,filter] duration-300"
          style={done ? undefined : { opacity: 0.35, filter: "grayscale(0.6)", pointerEvents: "none", userSelect: "none" }}
          aria-hidden={!done}
          inert={!done}
        >
          {mounted ? children : <div className="h-[420px] rounded-2xl border border-line bg-surface" />}
        </div>
        {!done && (
          <div className="absolute inset-0 flex items-start justify-center pt-16">
            <div className="rounded-full border border-line bg-surface px-4 py-2 text-[14px] text-ink-2 shadow-sm">
              Pick an answer above to start. It is only a guess, there is no penalty.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** "What to notice": collapsed until opened, and shows the prediction against the answer. */
export function Notice({ children, title = "What to notice" }: { children: React.ReactNode; title?: string }) {
  const { predict } = useScene();
  const [open, setOpen] = useState(false);
  const locked = predict !== null && predict.prediction === null;
  const p = predict?.prediction;
  const right = p && !p.skipped && p.choice === predict?.answer;

  return (
    <div className="not-prose my-6 rounded-xl border border-line bg-surface">
      <button
        data-notice-toggle
        onClick={() => !locked && setOpen(!open)}
        disabled={locked}
        aria-expanded={open}
        className="sb-focus flex w-full items-center gap-3 rounded-xl px-5 py-3.5 text-left disabled:cursor-not-allowed"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" aria-hidden>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
        <span className="font-semibold text-ink">{title}</span>
        <span className="ml-auto text-[13.5px] text-ink-3">
          {locked ? "after your prediction" : open ? "hide" : "show, once you have explored"}
        </span>
      </button>
      {open && (
        <div className="prose-sb border-t border-line px-5 pt-4 pb-2 text-[16px]">
          {predict && p && !p.skipped && (
            <p className="!mb-3 flex items-start gap-2 text-[15px]">
              <span
                className="mt-[3px] inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                style={{ background: right ? "var(--good-mark)" : "var(--ink-3)" }}
                aria-hidden
              >
                {right ? "✓" : "–"}
              </span>
              <span>
                {right ? "Your prediction was right: " : "You predicted "}
                {!right && <strong>{predict.options[p.choice!]}</strong>}
                {!right && ". The answer: "}
                <strong>{predict.options[predict.answer]}</strong>.
              </span>
            </p>
          )}
          {predict && p?.skipped && (
            <p className="!mb-3 text-[15px] text-ink-2">
              The answer: <strong className="text-ink">{predict.options[predict.answer]}</strong>.
            </p>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

/** The verdict on the prediction: "You predicted X. The answer: Y." */
function PredictionCheck() {
  const { predict } = useScene();
  const p = predict?.prediction;
  if (!predict || !p) return null;
  if (p.skipped)
    return (
      <p className="!mb-2 text-[15px] text-ink-2">
        The answer to the question at the top: <strong className="text-ink">{predict.options[predict.answer]}</strong>.
      </p>
    );
  const right = p.choice === predict.answer;
  return (
    <p className="!mb-2 flex items-start gap-2 text-[15px] text-ink-2">
      <span
        className="mt-[3px] inline-flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
        style={{ background: right ? "var(--good-mark)" : "var(--ink-3)" }}
        aria-hidden
      >
        {right ? "✓" : "–"}
      </span>
      <span>
        {right ? (
          <>
            Your guess was right: <strong className="text-ink">{predict.options[predict.answer]}</strong>.
          </>
        ) : (
          <>
            You guessed <strong className="text-ink">{predict.options[p.choice!]}</strong>. The answer is{" "}
            <strong className="text-ink">{predict.options[predict.answer]}</strong>, and the steps above show why.
          </>
        )}
      </span>
    </p>
  );
}

/**
 * The one idea of the scene. Visible once the guided steps are done (or skipped), so that it confirms what the
 * student has just seen instead of replacing the seeing.
 */
export function Takeaway({ children }: { children: React.ReactNode }) {
  const { guideDone, hasGuide, predict } = useScene();
  const open = guideDone || (!hasGuide && predict?.prediction != null);
  return (
    <div
      className="not-prose my-6 rounded-xl border px-5 py-4 transition-colors"
      style={
        open
          ? { borderColor: "color-mix(in srgb, var(--good-mark) 45%, transparent)", background: "color-mix(in srgb, var(--good-mark) 7%, var(--surface))" }
          : { borderColor: "var(--border)", background: "var(--surface)" }
      }
      data-takeaway={open ? "open" : "closed"}
    >
      <div className="mb-1 flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-wider" style={{ color: open ? "var(--good)" : "var(--ink-3)" }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
          <path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" />
        </svg>
        Takeaway
      </div>
      {open ? (
        <div className="prose-sb text-[16.5px]">
          <PredictionCheck />
          <div className="font-medium text-ink [&>p:last-child]:!mb-0">{children}</div>
        </div>
      ) : (
        <div className="text-[15px] text-ink-3">Do the steps above (or skip to free play), and the key idea of this scene appears here.</div>
      )}
    </div>
  );
}

/** A collapsed "go deeper" block: the math, the code, side notes. */
export function Deeper({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="not-prose group my-3 rounded-xl border border-line bg-surface">
      <summary className="sb-focus flex cursor-pointer list-none items-center gap-2 rounded-xl px-5 py-3 text-[15px] font-medium text-ink">
        <span className="text-ink-3 transition-transform group-open:rotate-90" aria-hidden>
          ▸
        </span>
        {title}
      </summary>
      <div className="prose-sb border-t border-line px-5 pt-4 pb-2 text-[16px]">{children}</div>
    </details>
  );
}

/** The scene's question in plain words, before any formula. */
export function Question({ children }: { children: React.ReactNode }) {
  return <div className="not-prose mb-4 max-w-[68ch] text-[18px] leading-relaxed text-ink [&_p]:mb-2">{children}</div>;
}