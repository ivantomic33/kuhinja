"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { formatDotDate } from "@/lib/billing/format-date";
import { ENTITLEMENTS_QUERY_KEY } from "@/lib/hooks/useEntitlements";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
import { queryKeys } from "@/lib/query/keys";
import { z } from "zod";

const K = settingsPagesSr.paket;
const resultSchema = z.object({ cancelAtPeriodEnd: z.boolean(), periodEnd: z.string() });
const errorSchema = z.object({ error: z.object({ code: z.string() }) });

type Props = {
  /** Subscription already scheduled to end (Paddle `scheduled_change.action === "cancel"`). */
  cancelAtPeriodEnd: boolean;
  periodEnd: string | null;
};

/** Podešavanja · Paket: otkazivanje na kraju plaćenog perioda bez Paddle portala (samo vlasnik). */
export function CancelSubscription({ cancelAtPeriodEnd, periodEnd }: Props) {
  const router = useRouter();
  const query = useQueryClient();
  const [canceled, setCanceled] = useState(cancelAtPeriodEnd);
  const [end, setEnd] = useState(periodEnd);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const date = formatDotDate(end);

  async function submit(cancel: boolean) {
    if (pending) return;
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/billing/cancellation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancelAtPeriodEnd: cancel }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const code = errorSchema.safeParse(body).data?.error.code;
        throw new Error(K.errors[code ?? ""] ?? K.errors.default);
      }
      const result = resultSchema.parse(body);
      setCanceled(result.cancelAtPeriodEnd);
      setEnd(result.periodEnd);
      setConfirmOpen(false);
      if (!result.cancelAtPeriodEnd) setNotice(K.resumed);
      void query.invalidateQueries({ queryKey: ENTITLEMENTS_QUERY_KEY });
      void query.invalidateQueries({ queryKey: queryKeys.plan });
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : K.errors.default);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="tb-cd" aria-labelledby="st-cancel-title">
      <div className="tb-cd-h">
        <h2 id="st-cancel-title">{K.cancelTitle}</h2>
      </div>
      <div className="tb-cd-b grid gap-3">
        {canceled ? (
          <p role="status" className="flex items-start gap-2 rounded-[10px] border border-[var(--success-line)] bg-[var(--success-soft)] px-4 py-3 text-sm text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {K.canceledUntil(date)}
          </p>
        ) : (
          <p className="text-ui-sm text-text-2">{K.cancelText}</p>
        )}
        {notice ? <p role="status" className="text-ui-sm text-text-2">{notice}</p> : null}
        {!confirmOpen && error ? (
          <p role="alert" className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-[var(--danger-soft)] px-4 py-3 text-sm text-danger-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        ) : null}
      </div>
      <div className="tb-cd-f">
        <div className="st-actions">
          {canceled ? (
            <PrimaryButton variant="outline" loading={pending} disabled={pending} onClick={() => void submit(false)}>
              {K.undo}
            </PrimaryButton>
          ) : (
            <PrimaryButton
              variant="outline-danger"
              disabled={pending}
              onClick={() => { setError(null); setNotice(null); setConfirmOpen(true); }}
            >
              {K.cancel}
            </PrimaryButton>
          )}
        </div>
      </div>
      <ConfirmSheet
        open={confirmOpen}
        onClose={() => { setConfirmOpen(false); setError(null); }}
        onConfirm={() => void submit(true)}
        title={K.cancelConfirmTitle}
        description={K.cancelConfirmText(date)}
        confirmLabel={K.cancelConfirm}
        cancelLabel={K.keep}
        loading={pending}
        error={error ?? undefined}
        danger
      />
    </section>
  );
}
