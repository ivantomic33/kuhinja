import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRight, Check, PlayCircle } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { HeroStage } from "./HeroStage";
import { MagneticLink } from "./MagneticLink";

const enter = (ms: number) => ({ "--enter-delay": `${ms}ms` }) as CSSProperties;

export function KitchenHero() {
  const copy = sr.marketing.home;
  // Only claims backed by content/faq.ts.
  const trust = sr.marketing.landing.trustLine;

  return (
    <section aria-labelledby="landing-hero-title" className="relative isolate pt-8 sm:pt-12 lg:pt-16">
      <div aria-hidden="true" className="fr-hero-glow pointer-events-none absolute -inset-x-[30vw] -top-24 bottom-0 -z-10" />
      <div aria-hidden="true" className="fr-grid-bg pointer-events-none absolute -inset-x-[20vw] -top-24 h-[640px] -z-10" />

      <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-8 xl:gap-14">
        <div className="relative z-10 max-w-xl">
          <p className="fr-eyebrow fr-enter" style={enter(0)}>
            <span className="size-1.5 rounded-full bg-accent shadow-[0_0_10px_var(--accent)]" aria-hidden="true" />
            {copy.heroEyebrow}
          </p>
          <h1 id="landing-hero-title" className="fr-display fr-enter mt-6 text-text" style={enter(80)}>
            {copy.heroTitleLead} <span className="fr-accent-text">{copy.heroTitleAccent}</span>
          </h1>
          <p className="fr-enter mt-6 max-w-[34rem] text-base leading-relaxed text-text-2 sm:text-lg" style={enter(180)}>
            {copy.heroSubtitle}
          </p>
          <div className="fr-enter mt-9 flex flex-col gap-3 sm:flex-row" style={enter(280)}>
            <MagneticLink
              id="landing-hero-cta"
              data-landing-cta="hero"
              href="/register"
              prefetch={false}
              className="fr-btn fr-btn-primary focus-ring"
            >
              {copy.primaryCta}
              <ArrowRight size={18} aria-hidden="true" />
            </MagneticLink>
            <Link href="#kako-radi" className="fr-btn fr-btn-ghost focus-ring">
              <PlayCircle size={18} aria-hidden="true" className="text-accent" />
              {copy.secondaryCta}
            </Link>
          </div>
          <ul className="fr-enter mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-2" style={enter(380)}>
            {trust.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check size={15} aria-hidden="true" className="text-accent" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="fr-enter relative" style={enter(200)}>
          <HeroStage />
        </div>
      </div>
    </section>
  );
}
