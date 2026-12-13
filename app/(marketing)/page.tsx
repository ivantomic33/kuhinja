import type { Metadata } from "next";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { MarketingJsonLd } from "@/components/marketing/MarketingJsonLd";
import { MobileCta } from "@/components/marketing/MobileCta";
import { Reveal } from "@/components/marketing/Reveal";
import { SocialProof, TrustBar } from "@/components/marketing/SocialProof";
import { BenefitsStrip } from "@/components/marketing/landing/BenefitsStrip";
import { Ecosystem } from "@/components/marketing/landing/Ecosystem";
import { FinalCta } from "@/components/marketing/landing/FinalCta";
import { FoodCostShowcase } from "@/components/marketing/landing/FoodCostShowcase";
import { KitchenHero } from "@/components/marketing/landing/KitchenHero";
import { LandingPointerFx } from "@/components/marketing/landing/LandingPointerFx";
import { Pricing } from "@/components/marketing/landing/Pricing";
import { ProductShowcase } from "@/components/marketing/landing/ProductShowcase";
import { WhyFoodrino } from "@/components/marketing/landing/WhyFoodrino";
import { Workflow } from "@/components/marketing/landing/Workflow";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema, LANDING_FAQ_ITEMS } from "@/content/faq";
import * as sr from "@/lib/i18n/sr";
import { publicPageMetadata } from "@/lib/seo/metadata";

// The interactive landing needs the request's CSP nonce on Next.js scripts.
export const dynamic = "force-dynamic";

export const metadata: Metadata = publicPageMetadata(
  sr.marketing.metaTitle,
  sr.marketing.metaDescription,
  "/",
  ["kuhinjski normativi", "cene recepata", "trebovanje", "raspored smena"],
);

export default function MarketingPage() {
  return (
    <>
      <MarketingJsonLd />
      <JsonLd data={faqPageSchema(LANDING_FAQ_ITEMS)} />
      <main className="page-gutter mx-auto w-full max-w-app pb-16 pt-4 lg:pt-6">
        <LandingPointerFx className="flex flex-col gap-24 sm:gap-28 lg:gap-36">
          <div className="flex flex-col gap-10 lg:gap-14">
            <KitchenHero />
            <BenefitsStrip />
          </div>
          <Reveal stagger><Ecosystem /></Reveal>
          <Reveal><ProductShowcase /></Reveal>
          <Reveal><FoodCostShowcase /></Reveal>
          <Reveal><Workflow /></Reveal>
          <Reveal stagger><WhyFoodrino /></Reveal>
          {/* Both render null until there is real, verifiable proof to show. */}
          <TrustBar />
          <SocialProof />
          <Reveal><Pricing /></Reveal>
          <Reveal><LandingFaq items={LANDING_FAQ_ITEMS} /></Reveal>
          <Reveal><FinalCta /></Reveal>
        </LandingPointerFx>
      </main>
      <MobileCta label={sr.marketing.home.primaryCta} />
    </>
  );
}
