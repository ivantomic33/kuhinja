import type { Metadata } from "next";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { LandingFinalCta } from "@/components/marketing/LandingFinalCta";
import { LandingHero } from "@/components/marketing/LandingHero";
import { LandingModules } from "@/components/marketing/LandingModules";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { MarketingJsonLd } from "@/components/marketing/MarketingJsonLd";
import { MobileCta } from "@/components/marketing/MobileCta";
import { Reveal } from "@/components/marketing/Reveal";
import { SocialProof } from "@/components/marketing/SocialProof";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema, LANDING_FAQ_ITEMS } from "@/content/faq";
import { serviceProvider } from "@/content/service-provider";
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
        <LandingHero />
        <section aria-labelledby="problem-title" className="rounded-2xl border border-border bg-surface px-5 py-6 sm:p-8">
          <h2 id="problem-title" className="mb-5 text-ui-2xl sm:text-ui-3xl">{copy.problemTitle}</h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {copy.problemQuestions.map((question) => (
              <li key={question} className="border-l-2 border-accent pl-4 text-base leading-relaxed text-text-2">
                {question}
              </li>
            ))}
          </ul>
        </section>
        <Reveal><LandingModules /></Reveal>
        <SocialProof />
        <Reveal><LandingPricing contactEmail={serviceProvider.email} /></Reveal>
        <Reveal><LandingFaq items={LANDING_FAQ_ITEMS} /></Reveal>
        <LandingFinalCta />
      </main>
      <MobileCta label={copy.primaryCta} />
    </>
  );
}
