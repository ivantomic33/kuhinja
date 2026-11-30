import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Calculator, Smartphone } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";

const copy = sr.marketing.landing;

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="grid items-center gap-8 border-b border-border pb-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12 lg:pb-16"
    >
      <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
        <p className="text-sm font-semibold text-accent">{copy.heroLabel}</p>
        <h1
          id="hero-title"
          className="max-w-[13em] text-balance text-[clamp(2rem,4.6vw,var(--fs-hero-wide))] leading-[1.08] text-text"
        >
          {copy.heroTitle}
        </h1>
        <p className="max-w-lg text-base leading-relaxed text-text-2 sm:text-lg">
          {copy.heroSubtitle}
        </p>
        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
          <Link
            id="landing-hero-cta"
            href="/register"
            prefetch={false}
            data-landing-cta="hero"
            className={`${primaryCtaClass} gap-2`}
          >
            {copy.primaryCta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="#paketi" className={secondaryCtaClass}>
            {copy.plansCta}
          </Link>
        </div>
        <p className="flex items-center gap-2 text-sm text-text-2">
          <Smartphone className="size-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>{copy.deviceLine}</span>
        </p>
      </div>

      <figure className="min-w-0 overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-mockup">
        <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-surface-2 p-4 text-sm font-medium">
          <span className="flex items-center gap-2 text-text-2">
            <Calculator className="size-5 shrink-0 text-accent" aria-hidden="true" />
            {copy.previewCaption}
          </span>
          <span className="tabular-nums text-text" aria-hidden="true">{copy.previewCost}</span>
        </figcaption>
        <Image
          src="/landing/recipe.webp"
          alt={copy.previewAlt}
          width={960}
          height={430}
          unoptimized
          priority
          className="h-auto w-full"
        />
      </figure>
    </section>
  );
}
