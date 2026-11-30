import Link from "next/link";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass } from "./landing-links";

const copy = sr.marketing.landing;

export function LandingFinalCta() {
  return (
    <section id="landing-end" aria-labelledby="closing-title">
      <div className="flex flex-col gap-5 rounded-2xl border border-border-strong bg-surface bg-[image:var(--gradient-accent-panel)] p-6 sm:p-8 md:flex-row md:items-center md:justify-between lg:p-12">
        <div className="min-w-0 max-w-xl">
          <h2
            id="closing-title"
            className="text-balance text-ui-2xl sm:text-ui-3xl"
          >
            {copy.closingTitle}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-text-2 sm:text-base">
            {copy.closingBody}
          </p>
        </div>
        <Link
          href="/register"
          prefetch={false}
          data-landing-cta="footer"
          className={`${primaryCtaClass} w-full shrink-0 sm:w-auto`}
        >
          {copy.primaryCta}
        </Link>
      </div>
    </section>
  );
}
