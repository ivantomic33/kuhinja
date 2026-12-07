import Link from "next/link";
import { ChevronRight, CreditCard } from "lucide-react";
import { CancelSubscription } from "@/components/billing/CancelSubscription";
import { PortalButton } from "@/components/billing/PortalButton";
import { PlanUsageCard } from "@/components/settings/PlanUsageCard";
import { StatusChip } from "@/components/ui/Chip";
import { StateLink } from "@/components/ui/RouteStates";
import { requireManageableSubscription } from "@/lib/billing/guard";
import { formatDotDate, loadBillingSummary } from "@/lib/billing/summary-server";
import { premiumPageSr as P, settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import * as sr from "@/lib/i18n/sr";
import { planDisplayName } from "@/lib/plan/entitlements";
import { requirePageRole } from "@/lib/workspace/server";

const K = S.paket;

/** Podešavanja · Paket i naplata (§9.12): kv, usage bars, portal text, Uporedi pakete / Upravljaj naplatom. */
export default async function BillingPage() {
  const active = await requirePageRole("chef");
  const [summary, subscription] = await Promise.all([
    loadBillingSummary(),
    // In-app cancellation (no Paddle account needed) is owner-only.
    active?.role === "owner" ? requireManageableSubscription() : null,
  ]);
  const cancellable = subscription && !("error" in subscription) ? subscription.subscription : null;
  const { details, paid, canManage } = summary;
  const status = details.billingStatus;
  const hasCustomer = Boolean(details.paddleCustomerId);
  const statusChip = status === "past_due"
    ? <StatusChip tone="warn">{P.pastDue}</StatusChip>
    : status === "trialing"
      ? <StatusChip tone="info">{P.trial}</StatusChip>
      : status === "canceled"
        ? <StatusChip tone="neutral">{P.canceled}</StatusChip>
        : <StatusChip tone="ok">{P.active}</StatusChip>;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="tb-cd" aria-labelledby="st-billing-title">
        <div className="tb-cd-h">
          <h2 id="st-billing-title">
            <span className="tb-ic" aria-hidden="true"><CreditCard /></span>
            {planDisplayName(summary.plan)}
            {statusChip}
          </h2>
          <Link href="/premium/ponuda" className="tb-tl focus-ring no-underline">
            {K.compare}<ChevronRight aria-hidden="true" />
          </Link>
        </div>
        <div className="tb-cd-b grid gap-3">
          <dl className="prem-kv">
            <div>
              <dt>{K.renewal}</dt>
              <dd className="tabular-nums">{paid ? formatDotDate(summary.renewalIso) ?? "—" : sr.billing.noExpiration}</dd>
            </div>
            <div>
              <dt>{K.price}</dt>
              <dd className="tabular-nums">{summary.priceLabel ? `${summary.priceLabel} ${P.perMonthShort}` : P.free}</dd>
            </div>
          </dl>
          <PlanUsageCard title={K.usageTitle} rows={summary.usage} variant="tiles" hideTitle />
          {!canManage ? <p className="text-ui-xs text-text-3">{K.managerOnly}</p> : null}
        </div>
        <div className="tb-cd-f">
          <span className="text-ui-sm text-text-2">{K.portalText}</span>
          <div className="st-actions">
            {canManage && hasCustomer ? (
              <PortalButton label={paid ? K.manage : sr.billing.management.portal} variant="outline" />
            ) : null}
            {!paid ? <StateLink href="/premium/ponuda">{K.browse}</StateLink> : null}
          </div>
        </div>
      </section>
      {cancellable ? (
        <CancelSubscription
          cancelAtPeriodEnd={cancellable.cancel_at_period_end}
          periodEnd={cancellable.current_period_end}
        />
      ) : null}
    </div>
  );
}
