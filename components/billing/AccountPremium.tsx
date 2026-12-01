import { Check, Minus } from "lucide-react";
import { PortalButton } from "@/components/billing/PortalButton";
import { PremiumPlans, type PremiumPlanCard } from "@/components/billing/PremiumPlans";
import { LANDING_FEATURE_LIMIT, PLANS } from "@/components/marketing/PlanCard";
import { PlanUsageCard } from "@/components/settings/PlanUsageCard";
import { StatusChip } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/PageHeader";
import { COMPARE_PLAN_KEYS, PREMIUM_COMPARE_ROWS } from "@/lib/billing/compare";
import { formatDotDate, planListPrice, type BillingSummary } from "@/lib/billing/summary-server";
import { premiumPageSr as P } from "@/lib/i18n/settings-pages";
import { getEntitlements, hasMinPlan, PLAN_IDS, planDisplayName, planRank, type PlanId } from "@/lib/plan/entitlements";

/** Next plan to recommend: Free/Starter → Pro, Pro → Team, Team → Business. */
export function recommendedPlan(plan: PlanId): PlanId | null {
  const pro = PLAN_IDS.find((id) => getEntitlements(id).scheduleInsights) ?? null;
  if (pro && !hasMinPlan(plan, pro)) return pro;
  return PLAN_IDS[planRank(plan) + 1] ?? null;
}

/**
 * Premium for every plan (§9.11): header + lead, current plan card,
 * Iskorišćenost, Paketi (D20 toggle), comparison table from entitlements.
 */
export function AccountPremium({ summary, hasYearly }: { summary: BillingSummary; hasYearly: boolean }) {
  const { details, plan, paid, canManage } = summary;
  const status = details.billingStatus;
  const planName = planDisplayName(plan);
  const renewal = formatDotDate(summary.renewalIso);
  const recommended = recommendedPlan(plan);
  const trialOpen = !paid && getEntitlements(plan).trialEligible && !details.paddleCustomerId;
  const trialPlan = PLAN_IDS.find((id) => getEntitlements(id).scheduleInsights) ?? null;

  const cards: PremiumPlanCard[] = PLANS.map((card) => ({
    id: card.id,
    name: card.name,
    description: card.description,
    users: card.users,
    features: card.features.slice(0, LANDING_FEATURE_LIMIT).map((feature) => feature.replace(/ \[Novo\]$/, "")),
    monthly: planListPrice(card.id),
    relation: card.id === plan ? "current" : planRank(card.id) > planRank(plan) ? "upgrade" : "downgrade",
    recommended: card.id === recommended,
    trial: trialOpen && card.id === trialPlan,
  }));

  const chip = status === "past_due"
    ? <StatusChip tone="warn">{P.pastDue}</StatusChip>
    : status === "trialing"
      ? <StatusChip tone="info">{P.trial}</StatusChip>
      : status === "canceled"
        ? <StatusChip tone="neutral">{P.canceled}</StatusChip>
        : <StatusChip tone="ok">{P.active}</StatusChip>;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title={P.title}
        lead={[paid ? P.lead(planName, renewal) : P.freeLead]}
        actions={paid && canManage && details.paddleCustomerId ? <PortalButton label={P.manage} variant="outline" /> : undefined}
      />

      <section className="tp-card prem-top" aria-labelledby="prem-current">
        <div className="prem-current">
          <div className="prem-current-h">
            <h2 id="prem-current">{planName}</h2>
            {chip}
          </div>
          <dl className="prem-kv">
            <div>
              <dt>{P.price}</dt>
              <dd className="tabular-nums">{summary.priceLabel ? `${summary.priceLabel} ${P.perMonthShort}` : P.free}</dd>
            </div>
            <div>
              <dt>{P.renewal}</dt>
              <dd className="tabular-nums">{renewal ?? "—"}</dd>
            </div>
          </dl>
          {status === "trialing" && renewal ? <p className="st-card-text">{P.trialEnds(renewal)}</p> : null}
          <p className="st-card-text">{paid ? P.paidText : P.freeText}</p>
        </div>
        <PlanUsageCard title={P.usageTitle} rows={summary.usage} variant="tiles" />
      </section>

      <PremiumPlans plans={cards} hasYearly={hasYearly} paid={paid} canManage={canManage} />

      <section className="tp-card prem-compare-card" aria-labelledby="prem-compare">
        <h2 id="prem-compare" className="prem-compare-title">{P.compareTitle}</h2>
        <div className="prem-compare-scroll">
          <table className="prem-compare">
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">{P.compareFeature}</span></th>
                {COMPARE_PLAN_KEYS.map((id) => (
                  <th key={id} scope="col" className={id === plan ? "is-current" : undefined}>{planDisplayName(id)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PREMIUM_COMPARE_ROWS.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {COMPARE_PLAN_KEYS.map((id) => {
                    const value = row.values[id];
                    return (
                      <td key={id} className={id === plan ? "is-current" : undefined}>
                        {value === true ? (
                          <Check className="mx-auto size-4 text-success" aria-label="da" />
                        ) : value === false ? (
                          <Minus className="mx-auto size-4 text-text-3" aria-label="ne" />
                        ) : (
                          <span className="tabular-nums">{value}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
