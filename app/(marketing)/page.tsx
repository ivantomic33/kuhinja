import type { Metadata } from "next";
import { LandingBento } from "@/components/marketing/LandingBento";
import { LandingCalculator } from "@/components/marketing/LandingCalculator";
import { LandingCompare } from "@/components/marketing/LandingCompare";
import { LandingFlow } from "@/components/marketing/LandingFlow";
import { LandingStats } from "@/components/marketing/LandingStats";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { LandingFinalCta } from "@/components/marketing/LandingFinalCta";
import { LandingHero } from "@/components/marketing/LandingHero";
import { LandingModules } from "@/components/marketing/LandingModules";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { LandingProblems } from "@/components/marketing/LandingProblems";
import { LandingSteps } from "@/components/marketing/LandingSteps";
import { MarketingJsonLd } from "@/components/marketing/MarketingJsonLd";
import { ModuleMarquee } from "@/components/marketing/ModuleMarquee";
import { MobileCta } from "@/components/marketing/MobileCta";
import { Reveal } from "@/components/marketing/Reveal";
import { SocialProof, TrustBar } from "@/components/marketing/SocialProof";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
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
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col overflow-x-clip gap-20 pb-12 pt-8 sm:gap-24 lg:gap-28 lg:pt-16">
        <SpotlightGroup className="contents">
        <LandingHero />
        <ModuleMarquee />
        <Reveal><TrustBar /></Reveal>
        <Reveal stagger><LandingStats /></Reveal>
        <Reveal stagger><LandingProblems /></Reveal>
        <Reveal><LandingCompare /></Reveal>
        <Reveal stagger><LandingSteps /></Reveal>
        <Reveal stagger><LandingFlow /></Reveal>
        <Reveal><LandingCalculator /></Reveal>
        <Reveal stagger><LandingModules /></Reveal>
        <Reveal stagger><LandingBento /></Reveal>
        <Reveal><LandingPricing /></Reveal>
        <Reveal stagger><SocialProof /></Reveal>
        <Reveal><LandingFaq items={LANDING_FAQ_ITEMS} /></Reveal>
        <Reveal><LandingFinalCta /></Reveal>
        </SpotlightGroup>
      </main>
      <MobileCta label={copy.primaryCta} />
    </>
  );
}
