"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  ChefHat,
  Package,
  UserPlus,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { cn } from "@/lib/utils/cn";

const copy = sr.onboarding.guide;
const S = copy.stepper;
const STEP_ICONS: LucideIcon[] = [UserPlus, Wheat, ChefHat, Calculator, Package];
const pad = (n: number) => String(n).padStart(2, "0");

/** Center of the 40px step dot, measured from the top of its row. */
const DOT_CENTER = 20;
const BEAM_CLASS =
  "absolute inset-x-0 top-0 block rounded-full bg-[linear-gradient(to_bottom,transparent,var(--accent)_12%,var(--accent)_70%,var(--warning))]";

/**
 * Getting-started steps as a scroll-driven timeline (adapted from the
 * Aceternity "Timeline" on 21st.dev): step titles stick on the left while an
 * accent beam fills the rail as you scroll, lighting up each step it reaches.
 * All content is server-rendered and visible without JS; only the beam and
 * the "reached" styling depend on scroll. `#korak-N` anchors sit on each row.
 */
export function StartTimeline() {
  const steps = copy.steps;
  const reduced = usePrefersReducedMotion();
  const railRef = useRef<HTMLOListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [height, setHeight] = useState(0);
  const [reachedCount, setReachedCount] = useState(0);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => setHeight(rail.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({
    target: railRef,
    offset: ["start 55%", "end 55%"],
  });
  const fill = useTransform(scrollYProgress, [0, 1], [0, height]);
  const beamOpacity = useTransform(scrollYProgress, [0, 0.04], [0, 1]);

  const syncReached = (value: number) => {
    let count = 0;
    itemRefs.current.forEach((item) => {
      if (item && value >= item.offsetTop + DOT_CENTER - 2) count += 1;
    });
    setReachedCount((prev) => (prev === count ? prev : count));
  };

  useMotionValueEvent(fill, "change", syncReached);
  // Re-sync after layout changes and hash jumps, when no scroll event follows.
  useEffect(() => syncReached(fill.get()), [height, fill]);

  const allReached = reduced || reachedCount >= steps.length;

  return (
    <div className="relative">
      <ol ref={railRef} aria-label={S.listLabel} className="relative flex flex-col">
        {/* Rail: dim track + scroll-linked accent beam with a glowing head. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-[19px] top-0 w-0.5 overflow-hidden rounded-full bg-border [mask-image:linear-gradient(to_bottom,transparent,#000_4%,#000_96%,transparent)]"
        >
          {reduced ? (
            // Server render and reduced motion: a static, full beam (no inline style, CSP-safe).
            <span className={`${BEAM_CLASS} h-full`} />
          ) : (
            <motion.span className={BEAM_CLASS} style={{ height: fill, opacity: beamOpacity }} />
          )}
        </span>
        {!reduced && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute left-[14px] z-20 -mt-1.5 size-3 rounded-full bg-accent shadow-[0_0_0_4px_var(--accent-soft-strong),0_0_24px_4px_var(--accent)]"
            style={{ top: fill, opacity: allReached ? 0 : beamOpacity }}
          />
        )}

        {steps.map((step, index) => {
          const Icon = STEP_ICONS[index] ?? BookOpen;
          const reached = reduced || index < reachedCount;
          const current = !reduced && index === reachedCount - 1 && !allReached;
          return (
            <li
              key={step.title}
              id={`korak-${index + 1}`}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              className="relative grid scroll-mt-28 gap-5 pb-14 pl-16 last:pb-0 md:grid-cols-[minmax(0,19rem)_1fr] md:gap-10 md:pb-24 md:pl-0"
            >
              {/* Sticky label column */}
              <div className="relative md:sticky md:top-28 md:self-start md:pl-20">
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute -left-16 top-0 z-10 grid size-10 place-items-center rounded-full border-2 transition-[border-color,background-color,color,box-shadow] duration-500 md:left-0",
                    reached
                      ? "border-accent bg-accent text-on-accent shadow-[0_0_0_6px_var(--accent-soft)]"
                      : "border-border-strong bg-surface text-text-3",
                    current && "tp-timeline-pulse",
                  )}
                >
                  {reached && !current ? (
                    <Check className="size-4" />
                  ) : (
                    <Icon className={cn("size-4", current && "text-on-accent")} />
                  )}
                </span>
                <p
                  aria-hidden="true"
                  className={cn(
                    "font-mono text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors duration-500",
                    reached ? "text-accent" : "text-text-3",
                  )}
                >
                  {S.progress(index + 1, steps.length)}
                </p>
                <h3
                  className={cn(
                    "mt-1.5 text-balance text-xl font-semibold leading-tight tracking-tight transition-colors duration-500 md:text-[1.75rem]",
                    reached ? "text-text" : "text-text-2",
                  )}
                >
                  {step.title}
                </h3>
              </div>

              {/* Content card */}
              <div
                className={cn(
                  "group relative overflow-hidden rounded-2xl border bg-surface p-6 transition-[border-color,transform] duration-500 sm:p-8",
                  reached ? "border-[var(--accent-line)]" : "border-border",
                )}
              >
                <div
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,var(--accent-soft),transparent_60%)] transition-opacity duration-700",
                    reached ? "opacity-100" : "opacity-0",
                  )}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -top-6 select-none text-[clamp(5rem,10vw,8rem)] font-semibold leading-none tracking-tighter text-[var(--accent-soft-strong)] tabular-nums"
                >
                  {pad(index + 1)}
                </span>
                <div className="relative">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[var(--accent-soft-strong)] text-accent">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <ul className="mt-5 flex max-w-xl flex-col gap-3">
                    {step.body.map((sentence) => (
                      <li key={sentence} className="flex gap-3 text-sm leading-relaxed text-text-2 sm:text-base">
                        <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                        {sentence}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={step.href}
                    prefetch={false}
                    className="focus-ring mt-7 inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:border-[var(--accent-line)] hover:text-accent"
                  >
                    {step.linkLabel}
                    <ArrowRight
                      className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Finish marker */}
      <div className="relative mt-10 flex items-center gap-4 pl-0">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full border-2 transition-colors duration-500",
            allReached
              ? "border-accent bg-[var(--accent-soft-strong)] text-accent"
              : "border-border-strong bg-surface text-text-3",
          )}
          aria-hidden="true"
        >
          <Check className="size-4" />
        </span>
        <p
          className={cn(
            "text-sm font-semibold transition-colors duration-500",
            allReached ? "text-accent" : "text-text-2",
          )}
        >
          {S.done}
        </p>
      </div>
    </div>
  );
}
