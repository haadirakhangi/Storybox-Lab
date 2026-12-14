"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * State that is mirrored in the URL query (?m=40&n=37), so that an exact setting can be linked from a slide or a
 * notebook cell. Reads the URL once after mounting (the page is static HTML), writes with replaceState.
 */
let pending: Record<string, string | null> = {};
let scheduled = false;

function flush() {
  scheduled = false;
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(pending)) {
    if (v === null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  pending = {};
  const s = url.toString().replace(/present=(&|$)/, "present$1");
  window.history.replaceState(window.history.state, "", s);
}

function write(key: string, value: string | null) {
  pending[key] = value;
  if (!scheduled) {
    scheduled = true;
    setTimeout(flush, 150);
  }
}

export function useUrlState<T>(
  key: string,
  initial: T,
  parse: (s: string) => T | undefined,
  serialize: (v: T) => string = String,
): [T, (v: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  const initialRef = useRef(initial);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get(key);
    if (raw !== null) {
      const v = parse(raw);
      // the URL is only known in the browser (the page is static HTML): read it once after hydration
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v !== undefined) setValue(v);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
        write(key, Object.is(next, initialRef.current) ? null : serialize(next));
        return next;
      });
    },
    [key, serialize],
  );
  return [value, set];
}

export const parseNum = (lo: number, hi: number) => (s: string) => {
  const v = Number(s);
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined;
};

export const parseBool = (s: string) => s === "1" || s === "true";
export const serBool = (b: boolean) => (b ? "1" : "0");

export function parseChoice<T extends string>(choices: readonly T[]) {
  return (s: string) => (choices.includes(s as T) ? (s as T) : undefined);
}
