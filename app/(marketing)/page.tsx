import type { Metadata } from "next";
import { LandingFaq } from "@/components/marketing/LandingFaq";
import { LandingFinalCta } from "@/components/marketing/LandingFinalCta";
import { LandingHero } from "@/components/marketing/LandingHero";
import { LandingModules } from "@/components/marketing/LandingModules";
import { LandingPilot } from "@/components/marketing/LandingPilot";
import { LandingPricing } from "@/components/marketing/LandingPricing";
import { LandingProblem } from "@/components/marketing/LandingProblem";
import { LandingShowcase } from "@/components/marketing/LandingShowcase";
import { LandingSteps } from "@/components/marketing/LandingSteps";
import { MarketingJsonLd } from "@/components/marketing/MarketingJsonLd";
import { MobileCta } from "@/components/marketing/MobileCta";
import { getBillingCatalog } from "@/lib/billing/catalog";
import { getPricingPlans } from "@/lib/billing/plans";
import { sr } from "@/lib/i18n/sr";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const revalidate = 300;

export const metadata: Metadata = publicPageMetadata(
  sr.marketing.metaTitle,
  sr.marketing.metaDescription,
  "/",
);

export default async function MarketingPage() {
  const copy = sr.marketing.landing;
  const plans = getPricingPlans(await getBillingCatalog());

  return (
    <>
      <MarketingJsonLd plans={plans} />
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-16 pb-16 pt-10 sm:gap-20 lg:gap-24 lg:pt-16">
        <p
          id="nalog-obrisan"
          role="status"
          className="hidden scroll-mt-24 rounded-lg border border-border bg-surface-2 px-4 py-3 text-sm text-text target:block"
        >
          {sr.auth.deleteAccountSuccess}
        </p>

        <LandingHero />
        <LandingProblem />
        <LandingSteps />
        <LandingModules />
        <LandingShowcase />
        <LandingPilot />
        <LandingPricing />
        <LandingFaq />
        <LandingFinalCta />
      </main>
      <MobileCta label={copy.primaryCta} />
    </>
  );
}
