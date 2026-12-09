"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

const query = "(prefers-reduced-motion: reduce)";

/** True inside the signed-in app: the app UI has no motion, whatever the OS setting. */
export const CalmMotionContext = createContext(false);

function subscribe(notify: () => void) {
  const media = window.matchMedia?.(query);
  if (!media) return () => {};
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function getSnapshot() {
  return window.matchMedia?.(query).matches ?? true;
}

export function usePrefersReducedMotion() {
  const calm = useContext(CalmMotionContext);
  const reduced = useSyncExternalStore(subscribe, getSnapshot, () => true);
  return calm || reduced;
}
