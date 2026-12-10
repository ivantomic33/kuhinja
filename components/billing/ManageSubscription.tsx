"use client";

import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, CheckCircle2, CircleAlert } from "lucide-react";
import { BillingPlanCard, BillingPortalCard } from "@/components/billing/BillingCards";
import { BentoCard } from "@/components/ui/BentoCard";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { changeBillingPlan } from "@/lib/billing/invoke";
import type { BillingCatalog } from "@/lib/billing/catalog";
import { PLANS, type BillingInterval, type PaidPlan } from "@/lib/billing/plans";
import { ENTITLEMENTS_QUERY_KEY, useEntitlements } from "@/lib/hooks/useEntitlements";
import { queryKeys } from "@/lib/query/keys";
import { formatShortDate } from "@/lib/utils/format";
import * as sr from "@/lib/i18n/sr";
import { paidPlans, billingIntervals } from "@/supabase/functions/_shared/billing-prices";
import { z } from "zod";
import { NativeSelect } from "@/components/ui/NativeSelect";

const changeResult = z.object({
  effective: z.enum(["now", "period_end"]),
  effectiveAt: z.number().optional(),
});
const cancellationResult = z.object({
  cancelAtPeriodEnd: z.boolean(),
  periodEnd: z.string(),
});
const copy = sr.billing.management;
type BillingAction = "change" | "renewal";
type Feedback = { action: BillingAction; tone: "success" | "error"; message: string };

function ActionFeedback({ feedback }: { feedback: Feedback }) {
  return feedback.tone === "success" ? (
    <p role="status" className="flex items-start gap-2 rounded-[10px] border border-[var(--success-line)] bg-[var(--success-soft)] px-4 py-3 text-sm text-success">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {feedback.message}
    </p>
  ) : (
    <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-danger-text">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {feedback.message}
    </p>
  );
}

type Props = {
  plan: PaidPlan;
  periodEnd: string | null;
  trialing: boolean;
  cancelAtPeriodEnd: boolean;
  catalog: BillingCatalog;
};

export function ManageSubscription({ plan, periodEnd, trialing, cancelAtPeriodEnd, catalog }: Props) {
  const formId = useId();
  const router = useRouter();
  const query = useQueryClient();
  const { data: entitlements } = useEntitlements();
  const [target, setTarget] = useState<PaidPlan>(plan);
  const [interval, setInterval] = useState<BillingInterval | "">("");
  const [cancellation, setCancellation] = useState<Props["cancelAtPeriodEnd"] | null>(null);
  const [end, setEnd] = useState(periodEnd);
  const [pending, setPending] = useState<BillingAction | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const canceling = cancellation ?? cancelAtPeriodEnd;
  const date = end ? formatShortDate(end) : null;
  const displayedPlan = entitlements?.plan ?? plan;
  const changeUnavailable = canceling
    ? copy.cancelFirst
    : !interval
      ? copy.chooseInterval
      : !catalog[target][interval]
        ? copy.chooseAvailable
        : undefined;

  function refresh() {
    void query.invalidateQueries({ queryKey: ENTITLEMENTS_QUERY_KEY });
    void query.invalidateQueries({ queryKey: queryKeys.plan });
    router.refresh();
  }

  async function submitChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!interval || pending || changeUnavailable) return;
    setPending("change");
    setFeedback(null);
    try {
      const response = await changeBillingPlan(target, interval);
      if (!response.ok) throw new Error();
      const result = changeResult.parse(await response.json());
      const message = result.effective === "period_end" && result.effectiveAt
        ? copy.changeScheduled(formatShortDate(new Date(result.effectiveAt * 1000).toISOString()))
        : copy.changeSaved;
      setFeedback({ action: "change", tone: "success", message });
      refresh();
    } catch {
      setFeedback({ action: "change", tone: "error", message: copy.changeError });
    } finally {
      setPending(null);
    }
  }

  async function toggleCancellation() {
    if (pending) return;
    setPending("renewal");
    setFeedback(null);
    try {
      const response = await fetch("/api/billing/cancellation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd: !canceling }),
      });
      if (!response.ok) throw new Error();
      const result = cancellationResult.parse(await response.json());
      setCancellation(result.cancelAtPeriodEnd);
      setEnd(result.periodEnd);
      setConfirmOpen(false);
      setFeedback({ action: "renewal", tone: "success", message: result.cancelAtPeriodEnd ? copy.canceled : copy.resumed });
      refresh();
    } catch {
      setFeedback({ action: "renewal", tone: "error", message: copy.renewalError });
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          <BillingPlanCard
            name={PLANS[displayedPlan].name}
            status={canceling ? copy.cancellationScheduled : trialing ? copy.trial : copy.active}
            tone={canceling ? "warning" : trialing ? "primary" : "success"}
            dateLabel={canceling ? copy.accessUntil : copy.periodEnd}
            dateValue={date ?? copy.dateUnavailable}
          />
          <BentoCard as="section" bodyClassName="gap-4 p-4 sm:p-6">
            <div>
              <h2 className="text-ui-lg font-semibold">{copy.changeTitle}</h2>
              <p className="mt-1 text-sm text-text-2">{copy.changeDescription}</p>
            </div>
            <form onSubmit={submitChange} className="flex min-w-0 flex-col items-start gap-4">
              <label className="flex w-full flex-col gap-2 text-sm font-medium">
                {copy.planLabel}
                <NativeSelect
                  containerClassName="w-full max-w-sm"
                  value={target}
                  disabled={Boolean(pending)}
                  onChange={(event) => {
                    const plan = paidPlans.find((key) => key === event.target.value);
                    if (!plan) return;
                    setTarget(plan);
                    if (interval && !catalog[plan][interval]) setInterval("");
                  }}
                >
                  {paidPlans.map((plan) => (
                    <option key={plan} value={plan} disabled={plan !== target && !catalog[plan].monthly && !catalog[plan].yearly}>
                      {PLANS[plan].name}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              <fieldset className="w-full min-w-0" disabled={Boolean(pending)} aria-describedby={changeUnavailable ? `${formId}-hint` : undefined}>
                <legend className="mb-2 text-sm font-medium">{copy.interval}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {billingIntervals.map((cycle) => {
                    const price = catalog[target][cycle];
                    return (
                      <label key={cycle} className="min-w-0">
                        <input
                          type="radio"
                          className="peer sr-only"
                          name={`${formId}-interval`}
                          value={cycle}
                          checked={interval === cycle}
                          disabled={!price}
                          onChange={() => setInterval(cycle)}
                        />
                        <span className="flex h-full min-h-16 cursor-pointer flex-col justify-center gap-1 rounded-[10px] border border-border-strong bg-surface-2 px-3 py-2 text-sm peer-checked:border-accent peer-checked:bg-[var(--accent-soft)] peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-disabled:cursor-not-allowed peer-disabled:text-text-2">
                          <span>{copy[cycle]}</span>
                          <span className="font-semibold tabular-nums">{price?.label ?? copy.unavailable}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {changeUnavailable ? <p id={`${formId}-hint`} role="status" className="text-sm text-text-2">{changeUnavailable}</p> : null}
              <PrimaryButton type="submit" disabled={Boolean(pending || changeUnavailable)} loading={pending === "change"} rightIcon={<ArrowRight aria-hidden="true" />}>
                {copy.changeTitle}
              </PrimaryButton>
              {feedback?.action === "change" ? <ActionFeedback feedback={feedback} /> : null}
            </form>
          </BentoCard>
        </div>
        <div className="grid min-w-0 gap-4">
          <BillingPortalCard />
          <BentoCard as="section" bodyClassName="gap-4 p-4 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-text-2">
                <CalendarClock className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-ui-lg font-semibold">{copy.renewal}</h2>
            </div>
            <p className="text-sm leading-relaxed text-text-2">
              {canceling ? (date ? copy.keepAccess(date) : copy.cancellationScheduled) : copy.renewalDescription}
            </p>
            <PrimaryButton variant="secondary" fullWidth disabled={Boolean(pending)} loading={canceling && pending === "renewal"} onClick={() => {
              if (canceling) {
                void toggleCancellation();
                return;
              }
              setFeedback(null);
              setConfirmOpen(true);
            }}>
              {canceling ? copy.undo : copy.cancel}
            </PrimaryButton>
            {!confirmOpen && feedback?.action === "renewal" ? <ActionFeedback feedback={feedback} /> : null}
          </BentoCard>
        </div>
      </div>
      <ConfirmSheet
        open={confirmOpen}
        onClose={() => { setConfirmOpen(false); setFeedback(null); }}
        onConfirm={() => void toggleCancellation()}
        title={copy.cancelTitle}
        description={date ? copy.cancelDescription(date) : copy.renewalDescription}
        confirmLabel={copy.cancelConfirm}
        cancelLabel={sr.common.back}
        loading={pending === "renewal"}
        error={feedback?.action === "renewal" && feedback.tone === "error" ? feedback.message : undefined}
        danger
      />
    </>
  );
}
