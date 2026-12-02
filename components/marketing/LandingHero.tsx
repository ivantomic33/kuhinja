import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";
import { LivePortionTicket } from "./LivePortionTicket";

const copy = sr.marketing.landing;
// Claims come from approved copy (see `trustLine` in lib/i18n/sr.ts).
const trustItems = [...copy.trustLine, copy.deviceLine];

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate grid items-center gap-12 pt-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14"
    >
      <span
        aria-hidden="true"
        className="landing-tiles pointer-events-none absolute -inset-x-4 -bottom-16 -top-16 -z-10 sm:-inset-x-8"
      />
      <span
        aria-hidden="true"
        className="landing-glow pointer-events-none absolute -top-24 right-0 -z-10 h-[28rem] w-full max-w-3xl opacity-90 blur-3xl"
        style={{ background: "radial-gradient(ellipse at 65% 45%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 68%)" }}
      />

      <div className="flex min-w-0 flex-col gap-5">
        <p className="landing-enter inline-flex w-fit items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-sm font-semibold text-text">
          <span aria-hidden="true" className="landing-ping size-1.5 rounded-full bg-accent" />
          Kalkulator troška porcije za restorane
        </p>
        <h1
          id="hero-title"
          className="landing-enter landing-enter-d1 max-w-[12em] text-balance text-[clamp(2.25rem,5vw,var(--fs-hero-wide))] font-semibold leading-[1.04] tracking-tight text-text"
        >
          {copy.heroTitle}
        </h1>
        <p className="landing-enter landing-enter-d2 max-w-lg text-base leading-relaxed text-text-2 sm:text-lg">
          {copy.heroSubtitle}
        </p>
        <div className="landing-enter landing-enter-d3 flex flex-col gap-3 pt-1 min-[420px]:flex-row min-[420px]:flex-wrap">
          <Link
            id="landing-hero-cta"
            href="/register"
            prefetch={false}
            data-landing-cta="hero"
            className={`${primaryCtaClass} group gap-2`}
          >
            {copy.primaryCta}
            <ArrowRight
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
              aria-hidden="true"
            />
          </Link>
          <Link href="#paketi" className={secondaryCtaClass}>
            {copy.plansCta}
          </Link>
        </div>
        <ul className="landing-enter landing-enter-d4 landing-rule mt-1 flex flex-col gap-2 pt-5 text-sm text-text-2">
          {trustItems.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <figure className="landing-enter-media relative mx-auto w-full min-w-0 max-w-xl lg:max-w-none">
        <Image
          src="/landing/pileca-supa.webp"
          alt={copy.previewAlt}
          width={1280}
          height={720}
          unoptimized
          priority
          className="h-auto w-full rounded-xl ring-1 ring-border-strong/70 shadow-mockup"
        />
        <figcaption className="landing-float relative mx-auto -mt-6 w-[calc(100%-2rem)] max-w-xs [filter:drop-shadow(0_16px_28px_rgb(0_0_0/0.5))] sm:absolute sm:-bottom-14 sm:-left-6 sm:mx-0 sm:mt-0 sm:w-72">
          <LivePortionTicket />
        </figcaption>
      </figure>
    </section>
  );
}
