"use client";

import { useCallback, useEffect, useState } from "react";

/** A student's predictions, kept in localStorage (never sent anywhere). */
export type Prediction = { choice: number | null; skipped: boolean };

const KEY = (id: string) => `sbl:pred:${id}`;
const EVENT = "sbl:predictions";

export function usePrediction(id: string): [Prediction | null, (p: Prediction | null) => void] {
  const [value, setValue] = useState<Prediction | null>(null);

  useEffect(() => {
    const read = () => {
      try {
        const raw = localStorage.getItem(KEY(id));
        setValue(raw ? (JSON.parse(raw) as Prediction) : null);
      } catch {
        setValue(null);
      }
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, [id]);

  const set = useCallback(
    (p: Prediction | null) => {
      setValue(p);
      try {
        if (p) localStorage.setItem(KEY(id), JSON.stringify(p));
        else localStorage.removeItem(KEY(id));
      } catch {
        /* private mode: keep it in memory */
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [id],
  );
  return [value, set];
}

/** Remove the stored predictions whose id starts with prefix (e.g. "rope-"). */
export function resetPredictions(prefix: string) {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith(KEY(prefix)))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}
