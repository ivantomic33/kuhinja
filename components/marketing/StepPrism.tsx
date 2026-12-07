"use client";

import { useEffect, useRef, useState } from "react";
import * as sr from "@/lib/i18n/sr";
import "./landing-fx.css";

const copy = sr.onboarding.guide;
const ROW = 80; // px; must match .fx-prism-row height so rays land on row centers

/**
 * Prism overview of the onboarding steps: a beam enters a prism and splits
 * into one coloured ray per step, each ending at that step's card.
 * Without JS or under reduced motion `data-fx` is never set and it renders
 * fully drawn.
 */
export function StepPrism() {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"pending" | "in">();

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (typeof IntersectionObserver === "undefined") return;
    setState("pending");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setState("in");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px", threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const steps = copy.steps;
  const h = steps.length * ROW;
  const cy = h / 2;
  return (
    <div ref={ref} data-fx={state} className="fx-prism mb-12 grid sm:grid-cols-[15rem_minmax(0,1fr)]">
      <svg className="hidden sm:block" width="240" height={h} viewBox={`0 0 240 ${h}`} aria-hidden="true">
        <defs>
          <linearGradient id="fx-prism-glass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--text)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--text)" stopOpacity="0.04" />
          </linearGradient>
        </defs>
        <path className="fx-prism-beam" d={`M0 ${cy} L95 ${cy}`} pathLength={1} />
        {steps.map((step, i) => {
          const d = `M122 ${cy} C175 ${cy} 185 ${i * ROW + ROW / 2} 240 ${i * ROW + ROW / 2}`;
          return (
            <g key={step.title}>
              <path className="fx-prism-ray" d={d} pathLength={1} />
              <path className="fx-prism-spark" d={d} pathLength={1} />
            </g>
          );
        })}
        <polygon
          className="fx-prism-glass"
          points={`110,${cy - 38} 144,${cy + 22} 76,${cy + 22}`}
          fill="url(#fx-prism-glass)"
        />
      </svg>
      <ol className="flex flex-col gap-2 sm:gap-0">
        {steps.map((step, i) => (
          <li key={step.title} className="fx-prism-row flex items-center">
            <div className="fx-prism-card flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 sm:max-w-md">
              <span className="fx-prism-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="sr-only">{copy.stepper.progress(i + 1, steps.length)}: </span>
                <span className="block text-sm font-semibold text-text">{step.title}</span>
                <span className="block text-xs leading-snug text-text-2">{step.body[0]}</span>
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
