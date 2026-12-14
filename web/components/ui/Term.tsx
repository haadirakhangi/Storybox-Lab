"use client";

import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY } from "@/lib/glossary";

/**
 * A glossary term: dotted underline; hover, focus or tap shows its one-sentence definition.
 *   <Term id="query">query</Term>        inline in the text
 *   <Terms ids={["query", "key"]} />     the "terms you need" row of a scene
 */
export function Term({ id, children, chip = false }: { id: string; children?: React.ReactNode; chip?: boolean }) {
  const entry = GLOSSARY[id];
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const tipId = useId();

  useEffect(() => {
    if (!pinned) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) {
        setPinned(false);
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [pinned]);

  if (!entry) return <>{children}</>;
  const show = open || pinned;
  return (
    <span ref={ref} className="relative inline-block" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-describedby={show ? tipId : undefined}
        aria-expanded={show}
        onFocus={() => setOpen(true)}
        onBlur={() => !pinned && setOpen(false)}
        onClick={() => setPinned(!pinned)}
        className={
          chip
            ? "sb-focus rounded-full border border-line bg-surface px-2.5 py-0.5 text-[13.5px] text-ink hover:border-[var(--axis)]"
            : "sb-focus cursor-help text-inherit underline decoration-dotted decoration-[1.5px] underline-offset-[3px]"
        }
        style={chip ? undefined : { textDecorationColor: "var(--ink-3)", font: "inherit" }}
      >
        {children ?? entry.term}
      </button>
      {show && (
        <span
          id={tipId}
          role="tooltip"
          className="absolute top-full left-0 z-50 mt-1.5 block w-[290px] rounded-lg border border-line bg-surface px-3.5 py-2.5 text-left text-[14px] leading-snug font-normal text-ink shadow-lg"
          style={{ fontStyle: "normal" }}
        >
          <span className="mb-0.5 block font-semibold">{entry.term}</span>
          <span className="block text-ink-2">{entry.def}</span>
          {entry.where && <span className="mt-1 block text-[12.5px] text-ink-3">{entry.where}</span>}
        </span>
      )}
    </span>
  );
}

export function Terms({ ids }: { ids: string[] }) {
  return (
    <div className="not-prose mb-5 flex flex-wrap items-center gap-1.5 text-[13.5px]">
      <span className="mr-1 text-ink-3">Words used here:</span>
      {ids.map((id) => (
        <Term key={id} id={id} chip />
      ))}
    </div>
  );
}
