"use client";

import { useMemo, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

/** The current theme (data-theme on <html>), updated when the toggle changes it. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light",
  );
}
export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("sbl:theme", theme);
  } catch {
    /* private mode */
  }
}

/** Read a CSS custom property (e.g. "--q") as it currently resolves. */
export function cssVar(name: string): string {
  if (typeof window === "undefined") return "#888";
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888";
}

/** The resolved values of some CSS variables, recomputed when the theme changes (client-only widgets). */
export function useCssVars<T extends string>(names: readonly T[]): Record<T, string> {
  const theme = useTheme();
  const key = names.join(",");
  return useMemo(
    () => Object.fromEntries(key.split(",").map((n) => [n, cssVar(n)])) as Record<T, string>,
    // the theme changes the resolved values
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme, key],
  );
}