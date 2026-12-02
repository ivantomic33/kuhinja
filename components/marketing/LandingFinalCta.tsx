import Link from "next/link";
import { Check } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass } from "./landing-links";

const copy = sr.marketing.landing;

export function LandingFinalCta() {
  return (
    <section id="landing-end" aria-labelledby="closing-title">
      <div className="relative isolate flex flex-col gap-5 overflow-hidden rounded-xl border border-accent/30 bg-surface bg-[image:var(--gradient-accent-panel)] p-6 sm:p-8 md:flex-row md:items-center md:justify-between lg:p-12">
        <span aria-hidden="true" className="landing-tiles pointer-events-none absolute inset-0 -z-10" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 -z-10 size-72 rounded-full blur-3xl"
          style={{ background: "color-mix(in srgb, var(--accent) 18%, transparent)" }}
        />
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
          <ul className="mt-4 flex flex-col gap-2 text-sm text-text-2 sm:flex-row sm:flex-wrap sm:gap-x-5">
            {copy.trustLine.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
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
