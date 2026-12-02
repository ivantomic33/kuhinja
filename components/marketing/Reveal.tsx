"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  /**
   * When true, direct children of any `.landing-stagger` element inside
   * this block animate in one after another instead of all at once.
   */
  stagger?: boolean;
  className?: string;
};

type RevealState = "idle" | "pending" | "in";

/**
 * Scroll reveal driven by CSS (`[data-reveal]` rules in globals.css).
 * Without JS — or with reduced motion — content renders fully visible.
 */
export function Reveal({ children, stagger = false, className }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<RevealState>("idle");

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;

    // Already on screen at mount: leave it alone so it doesn't flash.
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.9) return;

    setState("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("in");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-motion-surface
      data-reveal={state === "idle" ? undefined : state}
      data-reveal-stagger={stagger ? "" : undefined}
      className={className}
    >
      {children}
    </div>
  );
}
