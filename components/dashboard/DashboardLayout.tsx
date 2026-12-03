import type { ReactNode } from "react";
import { BentoCard } from "@/components/ui/BentoCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { MotionCard } from "@/components/ui/MotionPrimitives";
import { SectionCardHeader } from "@/components/ui/SectionCardHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import { sr } from "@/lib/i18n/sr";
import styles from "./dashboard.module.css";

const previewHeight = "h-[184px]";
export const dashboardRowClass =
  "flex h-14 min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-3";

export function DashboardPreviewCard({
  title, count, href, onAdd, addLabel, emptyTitle, emptyIcon, hasItems, children, motionIndex,
}: {
  title: string;
  count: number | null;
  href: string;
  onAdd: () => void;
  addLabel: string;
  emptyTitle: string;
  emptyIcon: ReactNode;
  hasItems: boolean;
  children: ReactNode;
  motionIndex: number;
}) {
  return (
    <MotionCard as="div" index={motionIndex} className="rounded-[var(--radius-card)]">
      <BentoCard
        className="h-full"
        dense
        header={
          <SectionCardHeader
            title={title}
            count={count ?? undefined}
            href={hasItems ? href : undefined}
            onAdd={hasItems ? onAdd : undefined}
            addLabel={addLabel}
            singleLine
          />
        }
      >
        <div className={previewHeight}>
          {hasItems ? (
            <ul className="grid gap-2">{children}</ul>
          ) : count === null ? (
            <p className="grid h-full place-items-center text-sm text-text-2">{sr.listStates.dashboard.unavailable}</p>
          ) : (
            <EmptyState
              icon={emptyIcon}
              title={emptyTitle}
              actionLabel={addLabel}
              onAction={onAdd}
              className="h-full gap-2 px-3 py-3 [&>div:first-child]:size-11"
            />
          )}
        </div>
      </BentoCard>
    </MotionCard>
  );
}

/** Loading state shaped like the Tabla grid: header, action tiles, hero + attention, KPI strip, chart + recipes, 2 cards. */
export function DashboardSkeleton() {
  const card = (key: number, rows = 3) => (
    <div key={key} className="tb-cd">
      <div className="tb-cd-h"><Skeleton className="h-5 w-40" /></div>
      <div className="tb-cd-b grid gap-2">
        {Array.from({ length: rows }, (_, row) => <Skeleton key={row} className="h-11 w-full" />)}
      </div>
    </div>
  );
  return (
    <div className={styles.dashboard} role="status" aria-label={sr.listStates.dashboard.loading} aria-busy="true">
      <div className="tp-ph">
        <h1 className="sr-only">{sr.dashboard.title}</h1>
        <div className="grid gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-11 w-40" />
      </div>
      <div className="flex flex-wrap gap-2.5">
        {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-11 w-36 rounded-full" />)}
      </div>
      <div className={styles.operations}>
        <div className="tb-cd tb-hero">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-13 w-40" />
          <Skeleton className="h-2 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
        {card(0, 4)}
      </div>
      <div className={styles.metrics}>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="tp-kpi">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
      <div className={styles.analytics}>{card(1, 4)}{card(2, 4)}</div>
      <div className={styles.operations}>{[3, 4].map((key) => card(key))}</div>
    </div>
  );
}
