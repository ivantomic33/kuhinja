import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Smartphone } from "lucide-react";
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
          {/* A/B alternative: „Znaj tačnu cenu svake porcije, pre nego što je poručiš.“ i „Od nabavne cene do tanjira, sve na jednom mestu.“ */}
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
        <p className="text-sm text-text-2">{copy.trustLine.join(" · ")}</p>
      </div>

      <figure className="min-w-0">
        <div className="overflow-hidden rounded-t-2xl border border-border-strong bg-surface-2 shadow-mockup">
          <div className="grid h-6 place-items-center" aria-hidden="true">
            <span className="size-1.5 rounded-full bg-text-3" />
          </div>
          <Image
            src="/landing/recipe.webp"
            alt={copy.previewCaption}
            width={960}
            height={430}
            unoptimized
            priority
            className="h-auto w-full"
          />
        </div>
        <div className="mx-auto h-2 rounded-b-2xl border border-t-0 border-border-strong bg-surface-3" aria-hidden="true" />
        <figcaption className="mt-3 text-center text-sm text-text-2">
          {copy.previewCaption}
        </figcaption>
      </figure>
    </section>
  );
}
