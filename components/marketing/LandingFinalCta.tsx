import Link from "next/link";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass, textLinkClass } from "./landing-links";
import { SiteFooterLinks } from "@/components/legal/SiteFooterLinks";

const copy = sr.marketing.landing;

export function LandingFinalCta() {
  return (
    <div id="landing-end" className="space-y-10">
      <section aria-labelledby="closing-title">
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

      <footer className="border-t border-border pt-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <p className="text-sm font-semibold text-text">{sr.app.name}</p>
          <nav aria-label="Podnožje" className="flex flex-wrap gap-x-4 text-sm">
            <Link href="/kako-poceti" className={textLinkClass}>
              {copy.footerHow}
            </Link>
            <Link href="/premium" className={textLinkClass}>
              {copy.footerPremium}
            </Link>
            <Link href="/login" prefetch={false} className={textLinkClass}>
              {sr.marketing.footerLogin}
            </Link>
          </nav>
        </div>
        <SiteFooterLinks className="mt-2" />
      </footer>
    </div>
  );
}
