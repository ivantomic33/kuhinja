import { ArrowLeft, ArrowRight } from "lucide-react";
import { BillingPlanCard, BillingPortalCard } from "@/components/billing/BillingCards";
import type { BadgeVariant } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { StateLink } from "@/components/ui/RouteStates";
import { sr } from "@/lib/i18n/sr";
import { planDisplayName } from "@/lib/plan/entitlements";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { formatShortDate } from "@/lib/utils/format";

const copy = sr.billing.management;

export default async function BillingPage() {
  const details = await getPlanDetails();
  const paid = details.plan !== "free";
  const status = details.billingStatus;
  const canManage = paid && (status === "active" || status === "trialing");
  const hasBillingPeriod = paid || status === "past_due";
  const periodEnd = details.currentPeriodEnd ?? details.planExpiresAt;
  const [label, tone]: [string, BadgeVariant] = status === "past_due"
    ? [copy.pastDue, "warning"]
    : canManage ? [status === "trialing" ? copy.trial : copy.active, status === "trialing" ? "accent" : "success"]
      : paid ? [status === "canceled" ? copy.noRenewal : copy.access, "neutral"]
        : [copy.ended, "neutral"];

  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title={sr.billing.title}
        description={copy.overview}
        action={
          <StateLink href="/settings" variant="ghost">
            <ArrowLeft className="mr-2 size-4" aria-hidden="true" />
            {copy.backToSettings}
          </StateLink>
        }
      />
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <BillingPlanCard
          name={planDisplayName(details.plan)}
          status={label}
          tone={tone}
          dateLabel={hasBillingPeriod ? copy.periodEnd : sr.billing.title}
          dateValue={hasBillingPeriod ? (periodEnd ? formatShortDate(periodEnd) : copy.dateUnavailable) : copy.noCharge}
          action={canManage ? (
            <StateLink href="/premium/upravljanje">
              {copy.title} <ArrowRight className="ml-2 size-4" aria-hidden="true" />
            </StateLink>
          ) : !paid && status !== "past_due" ? (
            <StateLink href="/premium">{copy.choosePlan}</StateLink>
          ) : null}
        />
        <BillingPortalCard available={Boolean(details.paddleCustomerId)} />
      </div>
    </div>
  );
}
