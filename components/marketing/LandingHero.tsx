import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";
import { HeroRotatingWord } from "./HeroRotatingWord";
import { LivePortionTicket } from "./LivePortionTicket";
import { SteamPaths } from "./SteamPaths";

const copy = sr.marketing.landing;
// Last two words get the accent gradient; the dish name at the end rotates.
const titleWords = copy.heroTitle.split(" ");
const titleLead = titleWords.slice(0, -2).join(" ");
const titleAccent = titleWords.at(-2) ?? "";

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      data-spotlight
      className="relative isolate grid items-center gap-12 pt-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14"
    >
      <span
        aria-hidden="true"
        className="landing-tiles pointer-events-none absolute -inset-x-4 -bottom-16 -top-16 -z-10 sm:-inset-x-8"
      />
      <span
        aria-hidden="true"
        className="fx-hero-grid pointer-events-none absolute inset-0 -z-10"
      />
      <SteamPaths className="absolute -inset-x-4 -bottom-16 -top-24 -z-10 h-[calc(100%+10rem)] w-[calc(100%+2rem)] sm:-inset-x-8 sm:w-[calc(100%+4rem)]" />
      {/* Warm light cone from the top-left, like a heat lamp over the pass. */}
      <svg
        aria-hidden="true"
        className="fx-spotlight pointer-events-none absolute -top-40 left-0 -z-10 h-[169%] w-[138%] md:-top-24 md:left-40 lg:w-[84%]"
        viewBox="0 0 3787 2842"
        fill="none"
      >
        <g filter="url(#hero-spotlight-blur)">
          <ellipse
            cx="1924.71"
            cy="273.501"
            rx="1924.71"
            ry="273.501"
            transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
            fill="#FFD3B8"
            fillOpacity="0.16"
          />
        </g>
        <defs>
          <filter
            id="hero-spotlight-blur"
            x="0.86"
            y="0.84"
            width="3785.16"
            height="2840.26"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="151" />
          </filter>
        </defs>
      </svg>
      <span
        aria-hidden="true"
        className="landing-glow pointer-events-none absolute -top-24 right-0 -z-10 h-[28rem] w-full max-w-3xl opacity-90 blur-3xl"
        style={{ background: "radial-gradient(ellipse at 65% 45%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 68%)" }}
      />

      <div className="flex min-w-0 flex-col gap-5">
        <p className="landing-enter fx-beam inline-flex w-fit items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-3 py-1 text-sm font-semibold text-text">
          <span aria-hidden="true" className="landing-ping size-1.5 rounded-full bg-accent" />
          Kalkulator troška porcije za restorane
        </p>
        <h1
          id="hero-title"
          className="landing-enter landing-enter-d1 max-w-[12em] text-balance text-[clamp(2.25rem,5vw,var(--fs-hero-wide))] font-semibold leading-[1.04] tracking-tight text-text"
        >
          <span className="sr-only">{copy.heroTitle}</span>
          <span aria-hidden="true">
            {titleLead}{" "}
            <span className="fx-gradient-text">{titleAccent}</span>{" "}
          </span>
          <HeroRotatingWord words={copy.heroRotatingWords} />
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
            className={`${primaryCtaClass} fx-shine group gap-2 shadow-[0_8px_30px_-8px_color-mix(in_srgb,var(--accent)_70%,transparent)]`}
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
      </div>

      <figure className="landing-enter-media relative mx-auto w-full min-w-0 max-w-xl lg:max-w-none">
        <div className="relative">
        {/* CSS 3D laptop; the lid opens once on load to reveal the screenshot. */}
        <div className="fx-laptop">
          <div className="fx-laptop-scene">
            <div className="fx-laptop-lid">
              <div className="fx-laptop-screen">
                {/* The screenshot carries its own browser frame (1200×656 at 40,32 on a
                    1280×720 canvas); crop to it so the moving border hugs the frame. */}
                <div className="fx-browser fx-beam fx-beam-thick relative aspect-[1200/656] w-full overflow-hidden rounded-[3px]">
                  <Image
                    src="/landing/pileca-supa.webp"
                    alt={copy.previewAlt}
                    width={1280}
                    height={720}
                    unoptimized
                    priority
                    className="absolute left-[-3.3333%] top-[-4.878%] h-auto w-[106.6667%] max-w-none"
                  />
                </div>
              </div>
              <span aria-hidden="true" className="fx-laptop-back" />
              <span aria-hidden="true" className="fx-laptop-edge fx-laptop-edge-t" />
              <span aria-hidden="true" className="fx-laptop-edge fx-laptop-edge-l" />
              <span aria-hidden="true" className="fx-laptop-edge fx-laptop-edge-r" />
            </div>
            <div aria-hidden="true" className="fx-laptop-base">
              <span className="fx-laptop-shadow" />
              <span className="fx-laptop-keys" />
              <span className="fx-laptop-pad" />
              <span className="fx-laptop-front" />
              <span className="fx-laptop-side fx-laptop-side-l" />
              <span className="fx-laptop-side fx-laptop-side-r" />
            </div>
          </div>
        </div>
        <figcaption className="fx-laptop-ticket landing-float relative mx-auto -mt-6 w-[calc(100%-2rem)] max-w-xs [filter:drop-shadow(0_16px_28px_rgb(0_0_0/0.5))] sm:absolute sm:-bottom-10 sm:-left-2 sm:mx-0 sm:mt-0 sm:w-64">
          <LivePortionTicket />
        </figcaption>
        </div>
      </figure>
    </section>
  );
}
