import type { Metadata } from "next";
import { PremiumOffer } from "@/components/billing/PremiumPage";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = publicPageMetadata(
  "Paketi i cene za restorane",
  "Uporedi TreuPlate pakete za obračun troškova, recepte, zalihe i organizaciju smena. Izaberi mesečni ili godišnji plan koji odgovara tvojoj kuhinji.",
  "/premium",
);

export default function PricingPage() {
  return (
    <div className="min-h-dvh bg-background text-text">
      <MarketingHeader variant="premium" />
      <main className="page-gutter mx-auto max-w-7xl">
        <PremiumOffer guest />
      </main>
    </div>
  );
}
