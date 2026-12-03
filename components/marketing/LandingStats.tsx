"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3 } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";
import { useCountUp } from "./useCountUp";

const landing = sr.marketing.landing;
const copy = landing.stats;

// Every figure is a product fact backed by approved copy — no invented metrics.
const stats = [
  { value: landing.modules.length, label: copy.modules },
  { value: landing.howItWorksSteps.length, label: copy.steps },
  { value: 0, suffix: copy.currency, label: copy.free },
  { value: 2, label: copy.devices },
] as const;

/**
 * Product facts with counting numbers (after 21st.dev "Number Ticker"). Plain
 * text via rAF: NumberFlow injects a shadow <style> the landing CSP blocks.
 * Server HTML shows the real values; when the row starts below the fold the
 * numbers drop to zero and roll up once it scrolls into view.
 */
export function LandingStats() {
  const ref = useRef<HTMLElement>(null);
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (node.getBoundingClientRect().top < window.innerHeight * 0.9) return;

    setCounting(true);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setCounting(false);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} aria-labelledby="stats-title" className="flex flex-col items-center text-center">
      <SectionEyebrow icon={BarChart3}>{copy.eyebrow}</SectionEyebrow>
      <h2 id="stats-title" className={`${sectionTitleClass} mt-4`}>{copy.title}</h2>
      <dl className="landing-stagger mt-10 grid w-full grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map(({ value, label, ...rest }) => (
          <div key={label} data-spotlight className="fx-card fx-spot-border flex flex-col items-center gap-2 rounded-xl px-4 py-6 sm:py-8">
            <dt className="order-2 max-w-[14rem] text-sm leading-relaxed text-text-2">{label}</dt>
            <dd className="fx-stat-value order-1 whitespace-nowrap text-[clamp(2.5rem,6vw,3.5rem)] font-semibold leading-none tracking-tight">
              <StatNumber value={counting ? 0 : value} />
              {"suffix" in rest ? <span className="text-[0.45em] font-medium text-text-2">{rest.suffix}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StatNumber({ value }: { value: number }) {
  const shown = useCountUp(value, 1200);
  return <span className="tabular-nums">{Math.round(shown ?? value)}</span>;
}
