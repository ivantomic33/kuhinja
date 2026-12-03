"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "./landing-fx.css";

/**
 * One pointer listener for a whole area: writes the cursor position (px,
 * relative to each element) into `--mx` / `--my` on every `[data-spotlight]`
 * descendant, so CSS in landing-fx.css can draw the glow. No re-renders.
 * Skipped on touch-only devices and under reduced motion.
 */
export function SpotlightGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      root.querySelectorAll<HTMLElement>("[data-spotlight]").forEach((node) => {
        const rect = node.getBoundingClientRect();
        node.style.setProperty("--mx", `${x - rect.left}px`);
        node.style.setProperty("--my", `${y - rect.top}px`);
      });
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    root.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      root.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
