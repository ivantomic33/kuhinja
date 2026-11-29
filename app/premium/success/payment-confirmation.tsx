"use client";

import Link from "next/link";
import { ArrowRight, Check, Clock, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { sr } from "@/lib/i18n/sr";
import styles from "./payment-confirmation.module.css";

const maxAttempts = 15;

export type ConfirmedSubscription = { planName: string; trialing: boolean };

export function PaymentConfirmation({ confirmed }: { confirmed: ConfirmedSubscription | null }) {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const delayed = attempts >= maxAttempts;
  const copy = sr.billing.confirmation;

  useEffect(() => {
    if (confirmed || delayed) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      // Ask the server to reconcile active/trialing Paddle subs, then refresh RSC.
      try {
        await fetch("/api/billing/entitlements", { method: "POST", cache: "no-store", signal: controller.signal });
      } catch {
        // Refresh still re-runs the success page sync path.
      }
      if (controller.signal.aborted) return;
      setAttempts((count) => count + 1);
      router.refresh();
    }, 2_000);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempts, confirmed, delayed, router]);

  return (
    <main className="page-gutter mx-auto grid min-h-[65dvh] max-w-xl place-items-center py-12 text-center">
      <div className="w-full rounded-[var(--radius-card)] border border-border bg-surface px-6 py-9 sm:p-12">
        <div role="status" className="flex flex-col items-center gap-4">
          {confirmed ? (
            <span className={styles.successMark} aria-hidden="true">
              <Check className="size-9" strokeWidth={2.5} />
            </span>
          ) : (
            <span className="grid size-[72px] place-items-center rounded-full border border-border bg-surface-2 text-text-2" aria-hidden="true">
              {delayed ? <Clock className="size-8" /> : <LoaderCircle className="size-8 motion-safe:animate-spin" />}
            </span>
          )}
          <h1 className="text-2xl font-semibold text-text">
            {confirmed ? (confirmed.trialing ? copy.trialTitle : copy.activeTitle) : delayed ? copy.delayedTitle : copy.pendingTitle}
          </h1>
          <p className="max-w-xs text-text-2">
            {confirmed ? copy.plan(confirmed.planName) : delayed ? copy.delayed : copy.pending}
          </p>
        </div>
        {confirmed ? (
          <Link
            href="/dashboard"
            className="focus-ring mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-accent px-5 font-semibold text-text-on-accent hover:bg-accent-hover"
          >
            {copy.dashboard} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : delayed ? (
          <div className="mt-6 flex flex-col items-center gap-3">
            <PrimaryButton onClick={() => setAttempts(0)}>{copy.retry}</PrimaryButton>
            <Link href="/settings/billing" className="focus-ring rounded-sm text-sm font-semibold text-accent underline">
              {copy.billing}
            </Link>
          </div>
        ) : null}
      </div>
    </main>
  );
}
