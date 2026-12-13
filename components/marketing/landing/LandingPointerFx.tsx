"use client";

import { useEffect, useRef, type ReactNode } from "react";
import "../landing-fx.css";

const MAX_TILT = 5; // degrees

/**
 * One pointer listener for the landing page: writes `--mx` / `--my` (px) on
 * `[data-spotlight]` cards for the glow and `--rx` / `--ry` on the hovered
 * `[data-tilt]` card. No re-renders; off for touch and reduced motion.
 */
export function LandingPointerFx({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;
    let tilted: HTMLElement | null = null;

    const paint = () => {
      frame = 0;
      const target = document.elementFromPoint(x, y);
      const spot = target?.closest<HTMLElement>("[data-spotlight]");
      if (spot && root.contains(spot)) {
        const rect = spot.getBoundingClientRect();
        spot.style.setProperty("--mx", `${x - rect.left}px`);
        spot.style.setProperty("--my", `${y - rect.top}px`);
      }
      const tilt = target?.closest<HTMLElement>("[data-tilt]") ?? null;
      if (tilted && tilted !== tilt) {
        tilted.style.removeProperty("--rx");
        tilted.style.removeProperty("--ry");
      }
      tilted = tilt && root.contains(tilt) ? tilt : null;
      if (tilted) {
        const rect = tilted.getBoundingClientRect();
        const nx = (x - rect.left) / rect.width - 0.5;
        const ny = (y - rect.top) / rect.height - 0.5;
        tilted.style.setProperty("--rx", `${(-ny * MAX_TILT).toFixed(2)}deg`);
        tilted.style.setProperty("--ry", `${(nx * MAX_TILT).toFixed(2)}deg`);
      }
    };
    const onMove = (event: PointerEvent) => {
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      tilted?.style.removeProperty("--rx");
      tilted?.style.removeProperty("--ry");
      tilted = null;
    };
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    return () => {
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
