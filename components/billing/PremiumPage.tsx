import type { ReactNode } from "react";
import { CreditCard, FileText, RotateCcw } from "lucide-react";
import { ListPricePlans } from "@/components/billing/ListPricePlans";
import { PlanCompare } from "@/components/billing/PlanCompare";
import { PricingTiers } from "@/components/billing/PricingTiers";
import { tryLoadTiers, type Tier } from "@/lib/billing/tiers";
import { getVisitorCountry } from "@/lib/billing/visitor-country";
import { sr } from "@/lib/i18n/sr";

export async function PremiumOffer({
  guest,
  accountNotice,
}: {
  guest?: boolean;
  accountNotice?: ReactNode;
}) {
  const tierResult = tryLoadTiers();

  return (
    <PremiumPage
      guest={guest}
      tiers={"tiers" in tierResult ? tierResult.tiers : null}
      tiersError={"error" in tierResult ? tierResult.error : null}
      country={await getVisitorCountry()}
      accountNotice={accountNotice}
    />
  );
}

export default function PremiumPage({
  guest = false,
  tiers,
  tiersError,
  country,
  accountNotice,
}: {
  guest?: boolean;
  tiers: Tier[] | null;
  tiersError?: string | null;
  country?: string;
  accountNotice?: ReactNode;
}) {
  const hasTiers = Boolean(tiers && tiers.length > 0);

  return (
    <div className="flex min-w-0 flex-col gap-10 pb-12">
      <header className="prem-hero mx-auto mt-2 max-w-[820px] text-center">
        <p className="app-eyebrow">{sr.premium.eyebrow}</p>
        <h1 className="text-balance text-text">
          Paket za svaku kuhinju,{" "}
          <span className="landing-gradient-text">od prvog recepta do više lokala.</span>
        </h1>
        <p className="mt-3 text-ui-base text-text-2">
          {sr.premium.heroLead}
        </p>
      </header>

      <div className="trust mx-auto flex max-w-[960px] flex-wrap items-center justify-center gap-7 text-ui-sm text-text-2">
        <span className="inline-flex items-center gap-2">
          <RotateCcw className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustCancel}
        </span>
        <span className="inline-flex items-center gap-2">
          <CreditCard className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustPayments}
        </span>
        <span className="inline-flex items-center gap-2">
          <FileText className="size-4 text-text-3" aria-hidden="true" />
          {sr.premium.trustInvoice}
        </span>
      </div>

      {hasTiers ? (
        <div id="plans" className="scroll-mt-24">
          <PricingTiers
            tiers={tiers!}
            country={country}
            guest={guest}
            requireAuth={guest}
          />
        </div>
      ) : (
        <ListPricePlans guest={guest} />
      )}

      {tiersError && hasTiers ? (
        <p role="status" className="mx-auto max-w-xl text-center text-sm text-text-2">
          Neke lokalizovane cene trenutno nisu dostupne. Možeš nastaviti sa cenovnikom na koraku plaćanja.
        </p>
      ) : null}

      {accountNotice}

      <PlanCompare />
    </div>
  );
}
