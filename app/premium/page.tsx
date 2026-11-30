import type { Metadata } from "next";
import { PremiumOffer } from "@/components/billing/PremiumPage";
import { SiteFooter } from "@/components/legal/SiteFooter";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { APP_NAME } from "@/lib/config/app";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = publicPageMetadata(
  "Paketi i cene za restorane",
  `Uporedi ${APP_NAME} pakete za obračun troškova, recepte, zalihe i organizaciju smena. Izaberi mesečni ili godišnji plan koji odgovara tvojoj kuhinji.`,
  "/premium",
  ["TreuPlate paketi", "cene za restorane", "pretplata za ugostiteljstvo"],
);

export default function PricingPage() {
  return (
    <div className="min-h-dvh bg-background text-text">
      <MarketingHeader variant="premium" />
      <main className="page-gutter mx-auto max-w-7xl">
        <PremiumOffer guest />
      </main>
      <SiteFooter />
    </div>
  );
}
