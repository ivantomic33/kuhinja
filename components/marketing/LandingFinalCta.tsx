import Link from "next/link";
import { ArrowRight, Check, Flame } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";
import { SectionEyebrow } from "./SectionEyebrow";

const copy = sr.marketing.landing;

/** Closing call to action under a heat lamp, like a plate waiting at the pass. */
export function LandingFinalCta() {
  return (
    <section id="landing-end" aria-labelledby="closing-title">
      <div className="relative isolate flex flex-col items-center overflow-hidden rounded-2xl border border-border bg-background px-6 pb-12 pt-20 text-center sm:px-10 sm:pb-16 sm:pt-24">
        <span aria-hidden="true" className="landing-tiles kitchen-tiles pointer-events-none absolute inset-0 -z-20" />
        <span aria-hidden="true" className="fx-lamp">
          <span className="fx-lamp-glow" />
          <span className="fx-lamp-cone" />
          <span className="fx-lamp-bar" />
        </span>
        {/* Sparks rising toward the lamp. */}
        <span aria-hidden="true" className="fx-embers">
          {Array.from({ length: 14 }, (_, index) => (
            <span key={index} />
          ))}
        </span>

        <SectionEyebrow icon={Flame}>Spremno za servis</SectionEyebrow>
        <h2 id="closing-title" className="fx-heading mt-4 max-w-2xl text-balance text-[clamp(1.75rem,4vw,var(--fs-hero))] font-semibold leading-[1.08] tracking-tight">
          {copy.closingTitle}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-text-2 sm:text-base">
          {copy.closingBody}
        </p>

        <div className="mt-7 flex w-full flex-col justify-center gap-3 min-[420px]:w-auto min-[420px]:flex-row">
          <Link
            href="/register"
            prefetch={false}
            data-landing-cta="footer"
            className={`${primaryCtaClass} fx-shine group gap-2 shadow-[0_8px_30px_-8px_color-mix(in_srgb,var(--accent)_70%,transparent)]`}
          >
            {copy.primaryCta}
            <ArrowRight
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            />
          </Link>
          <Link href="#paketi" className={secondaryCtaClass}>
            {copy.plansCta}
          </Link>
        </div>

        <ul className="mt-8 flex flex-col items-center gap-2 text-sm text-text-2 sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
          {copy.trustLine.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
