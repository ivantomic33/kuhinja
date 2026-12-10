import type { ReactNode } from "react";
import { ArrowUpRight, CalendarDays, ReceiptText, WalletCards } from "lucide-react";
import { Badge, type BadgeVariant } from "@/components/ui/Badge";
import { BentoCard } from "@/components/ui/BentoCard";
import * as sr from "@/lib/i18n/sr";
import { PortalButton } from "./PortalButton";

const copy = sr.billing.management;

export function BillingPlanCard({
  name, status, tone, dateLabel, dateValue, action,
}: {
  name: string;
  status: string;
  tone: BadgeVariant;
  dateLabel: string;
  dateValue: string;
  action?: ReactNode;
}) {
  return (
    <BentoCard bodyClassName="gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--accent-soft)] text-accent">
            <WalletCards className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm text-text-2">{sr.billing.currentPlan}</p>
            <h2 className="text-ui-2xl font-semibold tracking-tight text-text">{name}</h2>
          </div>
        </div>
        <Badge variant={tone} appearance={tone === "primary" ? "solid" : "outline"}>{status}</Badge>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-4 border-t border-border pt-4">
        <div className="flex items-center gap-3">
          <CalendarDays className="size-5 shrink-0 text-text-3" aria-hidden="true" />
          <dl>
            <dt className="text-sm text-text-2">{dateLabel}</dt>
            <dd className="font-medium tabular-nums text-text">{dateValue}</dd>
          </dl>
        </div>
        {action}
      </div>
    </BentoCard>
  );
}

export function BillingPortalCard({ available = true }: { available?: boolean }) {
  return (
    <BentoCard as="section" bodyClassName="gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-text-2">
          <ReceiptText className="size-5" aria-hidden="true" />
        </span>
        <h2 className="text-ui-lg font-semibold">{copy.receipts}</h2>
      </div>
      <p className="text-sm leading-relaxed text-text-2">{available ? copy.receiptsDescription : copy.noReceipts}</p>
      {available ? (
        <PortalButton label={copy.portal} variant="secondary" rightIcon={<ArrowUpRight aria-hidden="true" />} />
      ) : null}
    </BentoCard>
  );
}
