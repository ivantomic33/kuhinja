import type { Metadata } from "next";
import { LandingBenefits } from "@/components/marketing/LandingBenefits";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { LandingFinalCta } from "@/components/marketing/LandingFinalCta";
import { LandingHero } from "@/components/marketing/LandingHero";
import { LandingModules } from "@/components/marketing/LandingModules";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { MarketingJsonLd } from "@/components/marketing/MarketingJsonLd";
import { MobileCta } from "@/components/marketing/MobileCta";
import { Reveal } from "@/components/marketing/Reveal";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema, LANDING_FAQ_ITEMS } from "@/content/faq";
import { sr } from "@/lib/i18n/sr";
import { publicPageMetadata } from "@/lib/seo/metadata";

// The interactive landing needs the request's CSP nonce on Next.js scripts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = publicPageMetadata(
  sr.marketing.metaTitle,
  sr.marketing.metaDescription,
  "/",
  ["kalkulator troška porcije", "kuhinjski normativi", "cene recepata", "trebovanje", "raspored smena"],
);

export default function MarketingPage() {
  const copy = sr.marketing.landing;

  return (
    <>
      <MarketingJsonLd />
      <JsonLd data={faqPageSchema(LANDING_FAQ_ITEMS)} />
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-16 pb-12 pt-8 sm:gap-20 lg:gap-24 lg:pt-16">
        <p
          id="nalog-obrisan"
          role="status"
          className="hidden scroll-mt-24 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-text target:block"
        >
          {sr.auth.deleteAccountSuccess}
        </p>

        <LandingHero />
        <Reveal><LandingModules /></Reveal>
        <Reveal><LandingBenefits /></Reveal>
        <Reveal><LandingPricing /></Reveal>
        <Reveal><LandingFaq items={LANDING_FAQ_ITEMS} /></Reveal>
        <LandingFinalCta />
      </main>
      <MobileCta label={copy.primaryCta} />
    </>
  );
}
