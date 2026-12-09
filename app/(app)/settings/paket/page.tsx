import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CancelSubscription } from "@/components/billing/CancelSubscription";
import { PortalButton } from "@/components/billing/PortalButton";
import { PlanUsageCard } from "@/components/settings/PlanUsageCard";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { StatusChip } from "@/components/ui/Chip";
import { StateLink } from "@/components/ui/RouteStates";
import { requireManageableSubscription } from "@/lib/billing/guard";
import { formatDotDate, loadBillingSummary } from "@/lib/billing/summary-server";
import { premiumPageSr as P, settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import * as sr from "@/lib/i18n/sr";
import { planDisplayName } from "@/lib/plan/entitlements";
import { requirePageRole } from "@/lib/workspace/server";

const K = S.paket;

/** Podešavanja · Paket i naplata: trenutni paket, iskorišćenost, naplata (portal), otkazivanje (vlasnik). */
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
    <>
      <SettingsSection id="st-plan" title={K.planTitle} description={K.planText}>
        <div className="stx-panel">
          <div className="stx-plan">
            <h3 className="stx-plan-name">{planDisplayName(summary.plan)}{statusChip}</h3>
            <Link href="/premium/ponuda" className="stx-link focus-ring">
              {K.compare}<ChevronRight aria-hidden="true" />
            </Link>
          </div>
          <dl className="stx-kv">
            <div>
              <dt>{K.renewal}</dt>
              <dd>{paid ? formatDotDate(summary.renewalIso) ?? "—" : sr.billing.noExpiration}</dd>
            </div>
            <div>
              <dt>{K.price}</dt>
              <dd>{summary.priceLabel ? `${summary.priceLabel} ${P.perMonthShort}` : P.free}</dd>
            </div>
          </dl>
        </div>
      </SettingsSection>

      <SettingsSection id="st-usage" title={K.usageTitle} description={K.usageText}>
        <PlanUsageCard title={K.usageTitle} rows={summary.usage} variant="meters" />
      </SettingsSection>

      <SettingsSection id="st-billing" title={K.billingTitle} description={K.billingText}>
        <div className="stx-panel">
          <div className="stx-panel-f">
            <span>{K.portalText}</span>
            <div className="st-actions">
              {canManage && hasCustomer ? (
                <PortalButton label={paid ? K.manage : sr.billing.management.portal} variant="outline" />
              ) : null}
              {!paid ? <StateLink href="/premium/ponuda">{K.browse}</StateLink> : null}
            </div>
          </div>
        </div>
        {!canManage ? <p className="stx-note">{K.managerOnly}</p> : null}
      </SettingsSection>

      {cancellable ? (
        <CancelSubscription
          cancelAtPeriodEnd={cancellable.cancel_at_period_end}
          periodEnd={cancellable.current_period_end}
        />
      ) : null}
    </>
  );
}
