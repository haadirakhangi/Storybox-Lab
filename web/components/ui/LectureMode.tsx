"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * Lecture mode ("present"): press P (or add ?present to the URL). Only the current scene is shown, large, without
 * the prose paragraphs; ←/→ (or PageUp/PageDown, the keys of a presenter remote) or the round arrow buttons at the
 * edges of the screen step through the scenes.
 *
 * Outside lecture mode the provider still tracks the scene in view, for the scene index.
 */

type LectureCtx = {
  present: boolean;
  setPresent: (on: boolean) => void;
  current: string | null;
  goTo: (id: string) => void;
  scenes: string[];
};

const Ctx = createContext<LectureCtx>({
  present: false,
  setPresent: () => {},
  current: null,
  goTo: () => {},
  scenes: [],
});

export function useLecture() {
  return useContext(Ctx);
}

function sceneIds(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>(".scene[id]")).map((el) => el.id);
}

/** The scene `delta` steps from the current one (null at either end). */
function neighbour(delta: number): string | null {
  const ids = sceneIds();
  const i = ids.indexOf(document.querySelector<HTMLElement>('.scene[data-current="true"]')?.id ?? "");
  const j = i + delta;
  return i >= 0 && j >= 0 && j < ids.length ? ids[j] : null;
}

/** A scene's title, from its heading (the "explain" section has none of its own). */
function sceneTitle(id: string): string {
  return document.getElementById(`${id}-title`)?.textContent?.trim() || (id === "explain" ? "Explain it in your own words" : id);
}

export function LectureProvider({ children }: { children: React.ReactNode }) {
  const [present, setPresentState] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [scenes, setScenes] = useState<string[]>([]);
  const presentRef = useRef(false);

  // initial state from the URL (?present, #scene) and the list of scenes on the page
  useEffect(() => {
    const ids = sceneIds();
    // the scenes and the URL are only known in the browser: read them once after hydration
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setScenes(ids);
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.slice(1);
    if (hash && ids.includes(hash)) setCurrent(hash);
    else if (ids.length) setCurrent(ids[0]);
    if (params.has("present")) {
      presentRef.current = true;
      setPresentState(true);
    }
    // pages are client-side navigations: re-scan when the DOM changes
    const mo = new MutationObserver(() => {
      const next = sceneIds();
      setScenes((prev) => (prev.join() === next.join() ? prev : next));
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    if (!scenes.length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!current || !scenes.includes(current)) setCurrent(scenes[0]); // keep the current scene valid
  }, [scenes, current]);

  // reflect the state on <html> and in the URL
  useEffect(() => {
    presentRef.current = present;
    const root = document.documentElement;
    if (present) root.dataset.present = "true";
    else delete root.dataset.present;
    const url = new URL(window.location.href);
    if (present) url.searchParams.set("present", "");
    else url.searchParams.delete("present");
    window.history.replaceState(window.history.state, "", url.toString().replace("present=", "present"));
  }, [present]);

  useEffect(() => {
    document.querySelectorAll<HTMLElement>(".scene[id]").forEach((el) => {
      el.dataset.current = el.id === current ? "true" : "false";
    });
    if (presentRef.current) window.scrollTo({ top: 0 });
  }, [current, present, scenes]);

  // the scene in view (normal mode)
  useEffect(() => {
    if (present || !scenes.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    scenes.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [present, scenes]);

  const goTo = useCallback(
    (id: string) => {
      setCurrent(id);
      if (!presentRef.current) document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [],
  );

  const setPresent = useCallback((on: boolean) => setPresentState(on), []);

  // keyboard: P toggles, Esc leaves, arrows step (only in lecture mode, and never while typing or on a slider)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "p" || e.key === "P") {
        setPresentState((p) => !p);
        e.preventDefault();
        return;
      }
      if (!presentRef.current) return;
      if (e.key === "Escape") {
        setPresentState(false);
        return;
      }
      const delta = ["ArrowRight", "PageDown"].includes(e.key) ? 1 : ["ArrowLeft", "PageUp"].includes(e.key) ? -1 : 0;
      const next = delta ? neighbour(delta) : null;
      if (next) {
        setCurrent(next);
        e.preventDefault();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const value = useMemo(() => ({ present, setPresent, current, goTo, scenes }), [present, setPresent, current, goTo, scenes]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {present && scenes.length > 1 && <LectureNav scenes={scenes} current={current} onGo={setCurrent} />}
    </Ctx.Provider>
  );
}

/**
 * Round previous/next buttons at the left and right edge of the screen (lecture mode only), each with the arrow key
 * that does the same. On screens too narrow for the margins they sit in the bottom corners instead.
 */
function LectureNav({ scenes, current, onGo }: { scenes: string[]; current: string | null; onGo: (id: string) => void }) {
  const i = current ? scenes.indexOf(current) : -1;
  const prev = i > 0 ? scenes[i - 1] : null;
  const next = i >= 0 && i < scenes.length - 1 ? scenes[i + 1] : null;
  // the titles live in the DOM (the scenes are rendered by the page); read them after each change
  const [titles, setTitles] = useState<{ prev: string; next: string }>({ prev: "", next: "" });
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTitles({ prev: prev ? sceneTitle(prev) : "", next: next ? sceneTitle(next) : "" });
  }, [prev, next]);

  return (
    <nav aria-label="Scenes" className="lecture-nav">
      <NavButton side="left" target={prev} title={titles.prev} onGo={onGo} />
      <NavButton side="right" target={next} title={titles.next} onGo={onGo} />
    </nav>
  );
}

function NavButton({ side, target, title, onGo }: { side: "left" | "right"; target: string | null; title: string; onGo: (id: string) => void }) {
  const left = side === "left";
  const label = left ? "Previous scene" : "Next scene";
  return (
    <div
      className={`group fixed bottom-5 z-30 flex flex-col items-center gap-1.5 min-[1440px]:bottom-auto min-[1440px]:top-1/2 min-[1440px]:-translate-y-1/2 ${
        left ? "left-5" : "right-5"
      } ${target ? "" : "pointer-events-none opacity-0"}`}
      aria-hidden={!target}
    >
      <button
        onClick={() => target && onGo(target)}
        disabled={!target}
        aria-label={target ? `${label}: ${title}` : label}
        title={target ? `${label}: ${title} (${left ? "←" : "→"} key)` : undefined}
        className="sb-focus flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-[0_2px_10px_rgba(0,0,0,0.12)] transition-[transform,background,border-color] hover:scale-105 hover:border-accent hover:bg-accent hover:text-white active:scale-95"
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          {left ? <path d="M15 5l-7 7 7 7" /> : <path d="M9 5l7 7-7 7" />}
        </svg>
      </button>
      <span className="flex items-center gap-1 text-[12px] text-ink-3">
        <kbd className="rounded border border-line bg-surface px-1.5 py-px font-mono text-[11px] text-ink-2">{left ? "←" : "→"}</kbd>
        {left ? "back" : "next"}
      </span>
      {/* the destination, sliding out next to the button on hover */}
      {target && (
        <span
          className={`pointer-events-none absolute top-[14px] hidden max-w-[260px] truncate rounded-md border border-line bg-surface px-2.5 py-1 text-[13px] text-ink-2 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 min-[1440px]:block ${
            left ? "left-[64px]" : "right-[64px]"
          }`}
        >
          {left ? "Back to: " : "Next: "}
          <span className="text-ink">{title}</span>
        </span>
      )}
    </div>
  );
}
