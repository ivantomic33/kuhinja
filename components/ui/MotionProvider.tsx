"use client";

import { MotionConfig, MotionGlobalConfig } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { CalmMotionContext } from "@/lib/hooks/usePrefersReducedMotion";

/**
 * The signed-in app has no motion: no press scale, no page fade, no entrance or
 * count-up animations. Framer jumps straight to the end state; the CSS side is
 * `.app-calm` in globals.css.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    MotionGlobalConfig.skipAnimations = true;
    // On <html>, not the shell div, so portaled sheets and menus are covered too.
    document.documentElement.classList.add("app-calm");
    // Client-side navigation back to the landing page keeps its animations.
    return () => {
      MotionGlobalConfig.skipAnimations = false;
      document.documentElement.classList.remove("app-calm");
    };
  }, []);

  return (
    <CalmMotionContext.Provider value>
      <MotionConfig reducedMotion="always">{children}</MotionConfig>
    </CalmMotionContext.Provider>
  );
}
