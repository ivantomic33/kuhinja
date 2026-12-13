import { ArrowRight } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { MagneticLink } from "./MagneticLink";

export function FinalCta() {
  const copy = sr.marketing.home;
  return (
    <section aria-labelledby="final-cta-title" className="fr-card fr-beam relative overflow-hidden px-6 py-16 text-center sm:px-12 sm:py-20">
      <div aria-hidden="true" className="fr-hero-glow pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="fr-grid-bg pointer-events-none absolute inset-0 opacity-60" />
      <div className="relative mx-auto flex max-w-2xl flex-col items-center">
        <h2 id="final-cta-title" className="fr-h2">
          {copy.finalTitle}
        </h2>
        <p className="mt-4 text-base text-text-2 sm:text-lg">{copy.finalBody}</p>
        <MagneticLink href="/register" prefetch={false} data-landing-cta="final" className="fr-btn fr-btn-primary focus-ring mt-8">
          {copy.primaryCta}
          <ArrowRight size={18} aria-hidden="true" />
        </MagneticLink>
      </div>
    </section>
  );
}
