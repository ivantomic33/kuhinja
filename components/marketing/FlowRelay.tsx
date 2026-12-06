"use client";

import { useEffect, useRef, type ReactNode } from "react";

const LEG_MS = 1100; // keep in sync with --leg in landing-fx.css
const HOLD_MS = 2600;
const RESET_MS = 700;

/**
 * Drives the supply-chain relay: lights each station (<li data-on>) in turn
 * while it is on screen, holds on the last one, then resets and loops.
 * Without JS or under reduced motion `data-running` is never set and CSS
 * shows every station lit.
 */
export function FlowRelay({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = ref.current;
    if (!list || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = Array.from(list.children) as HTMLElement[];
    let timer = 0;
    let step = 0;

    const tick = () => {
      if (step < items.length) {
        items[step].dataset.on = "";
        step += 1;
        timer = window.setTimeout(tick, step === items.length ? HOLD_MS : LEG_MS);
      } else {
        items.forEach((item) => delete item.dataset.on);
        step = 0;
        timer = window.setTimeout(tick, RESET_MS);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        window.clearTimeout(timer);
        if (entry?.isIntersecting) {
          list.dataset.running = "";
          items.forEach((item) => delete item.dataset.on);
          step = 0;
          timer = window.setTimeout(tick, 300);
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(list);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <ol ref={ref} className={className}>
      {children}
    </ol>
  );
}
