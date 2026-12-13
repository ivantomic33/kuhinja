"use client";

import Link from "next/link";
import { Suspense, use, type ReactNode } from "react";
import {
  CalendarDays, CheckCircle2, Flame, ReceiptText, ScanSearch, Sunrise, Trash2, TrendingDown, TrendingUp,
  Truck, Upload, type LucideIcon,
} from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusChip } from "@/components/ui/Chip";
import { buildDailyBrief, type BriefWarning, type DailyBrief as Brief } from "@/lib/dashboard/brief";
import type { BriefExtras } from "@/lib/dashboard/brief-server";
import type { HeroSales } from "@/lib/dashboard/hero-server";
import type { DashboardData, DashboardRecipeCosts } from "@/lib/dashboard/load";
import type { TablaToday } from "@/lib/dashboard/today";
import { dailyBriefCopy as c } from "@/lib/i18n/daily-brief";
import { dayShort, shortDate } from "@/lib/schedule/math";
import { belgradeDateString } from "@/lib/waste/period";
import { formatMoney, formatPercent } from "@/lib/utils/format";

type Props = {
  data: DashboardData;
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
  today: Promise<TablaToday>;
  extras: Promise<BriefExtras | null>;
};

function dayLabel(day: string): string {
  return `${dayShort[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7] ?? ""} ${shortDate(day)}`;
}

function yesterdayLabel(): string {
  const today = belgradeDateString();
  return dayLabel(new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10));
}

function Shell({ day, children }: { day: string; children: ReactNode }) {
  return (
    <section data-spotlight className="tb-cd tb-brief fx-spot-border" aria-label={c.aria}>
      <div className="tb-cd-h">
        <h2>
          <span className="tb-ic" aria-hidden="true"><Sunrise /></span>
          {c.title}
        </h2>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-text-2 tabular-nums">
          <CalendarDays className="size-3.5" aria-hidden="true" />{day}
        </span>
      </div>
      <div className="tb-brief-g">{children}</div>
    </section>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="tb-brief-b">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

function SalesBlock({ brief }: { brief: Brief }) {
  const sales = brief.sales;
  if (!sales) {
    return (
      <Block title={c.sales.title}>
        <div className="tb-brief-empty">
          <b>{c.sales.emptyTitle}</b>
          <p>{c.sales.emptyBody}</p>
          <Link href="/uvoz" className="tb-btn focus-ring"><Upload aria-hidden="true" />{c.sales.emptyCta}</Link>
        </div>
      </Block>
    );
  }
  const delta = sales.deltaPct;
  const vs = c.sales.vs(dayLabel(brief.compareDay));
  return (
    <Block title={c.sales.title}>
      {/* design-01: one total line with the change vs the compare day beside it. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 text-sm text-text-2 tabular-nums">
          {c.sales.total} <b className="text-text">{formatMoney(sales.revenue)} din</b>{" "}
          {c.sales.portionsCount(formatMoney(sales.portions, { fractionDigits: 0 }))}
        </p>
        {delta === null ? null : (
          <StatusChip tone={delta >= 0 ? "ok" : delta <= -10 ? "warn" : "info"}>
            {delta >= 0 ? <TrendingUp aria-hidden="true" className="size-3.5" /> : <TrendingDown aria-hidden="true" className="size-3.5" />}
            {formatPercent(delta, { signed: true })}<span className="sr-only"> {vs}</span>
          </StatusChip>
        )}
      </div>
      <p className="m-0 mt-1.5 text-xs text-text-3 tabular-nums">
        {delta === null ? `${c.sales.noCompare(dayLabel(brief.compareDay))} · ` : null}
        {c.sales.foodCost} {sales.pct === null ? "—" : formatPercent(sales.pct)}
      </p>
    </Block>
  );
}

function TopBlock({ brief }: { brief: Brief }) {
  return (
    <Block title={c.top.title}>
      {brief.top.length === 0 ? (
        <p className="tb-brief-muted">{c.top.empty}</p>
      ) : (
        <ol className="tb-brief-l">
          {brief.top.map((dish, index) => (
            <li key={dish.recipeId}>
              <span className="tb-brief-n" aria-hidden="true">{index + 1}</span>
              <span className="tb-nm">
                <b title={dish.name || undefined}>{dish.name || c.top.unknown}</b>
                <small className="tabular-nums">
                  {c.top.line(formatMoney(dish.portions, { fractionDigits: 0 }), formatMoney(dish.revenue))}
                </small>
              </span>
              <span className="tb-r">
                {dish.pct === null ? (
                  <small>{c.top.noCost}</small>
                ) : (
                  <b className={dish.over ? "tb-crit" : undefined}>{formatPercent(dish.pct)}</b>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Block>
  );
}

function StockBlock({ brief }: { brief: Brief }) {
  const stock = brief.stock;
  return (
    <Block title={c.stock.title}>
      {stock === null ? (
        <p className="tb-brief-muted">{c.stock.unavailable}</p>
      ) : stock.rows.length === 0 ? (
        <p className="tb-brief-ok"><CheckCircle2 aria-hidden="true" />{c.stock.empty}</p>
      ) : (
        <>
          <ul className="tb-brief-l">
            {stock.rows.map((row) => (
              <li key={row.name}>
                <span className="tb-nm">
                  <b>{row.name}</b>
                  <small>
                    {row.gone ? c.stock.none
                      : row.remainingShifts !== null ? c.stock.shifts(formatMoney(row.remainingShifts, { fractionDigits: 1 }))
                        : c.stock.underMin(row.min)}
                  </small>
                </span>
                <span className="tb-r"><b className={row.status === "crit" ? "tb-crit" : "tb-warn"}>{row.qty}</b></span>
              </li>
            ))}
          </ul>
          {stock.more > 0 ? <p className="tb-brief-muted">{c.stock.more(stock.more)}</p> : null}
        </>
      )}
    </Block>
  );
}

function warningView(warning: BriefWarning, compareDay: string): { icon: LucideIcon; text: string } {
  const w = c.warnings;
  switch (warning.kind) {
    case "dayOverTarget":
      return { icon: Flame, text: w.dayOverTarget(formatPercent(warning.pct), formatPercent(warning.max, { fractionDigits: 0 })) };
    case "dishesOverTarget":
      return { icon: Flame, text: w.dishesOverTarget(warning.count, warning.worst || c.top.unknown, formatPercent(warning.pct)) };
    case "revenueDrop":
      return { icon: TrendingDown, text: w.revenueDrop(formatPercent(warning.deltaPct, { signed: true }), dayLabel(compareDay)) };
    case "gap":
      return { icon: CalendarDays, text: `${warning.gap.title} — ${warning.gap.text}` };
    case "waste":
      return { icon: Trash2, text: w.waste(formatMoney(warning.amount)) };
    case "priceUp":
      return { icon: TrendingUp, text: w.priceUp(warning.change.name, formatPercent(warning.change.changePct, { signed: true })) };
    case "missingCost":
      return { icon: ReceiptText, text: w.missingCost(warning.count) };
    case "draftOrders":
      return { icon: Truck, text: w.draftOrders(warning.count) };
    case "consumption": {
      const { worst } = warning;
      const pct = worst.pct !== null ? formatPercent(-worst.pct, { fractionDigits: 0, signed: true }) : null;
      return { icon: ScanSearch, text: w.consumption(warning.count, worst.name, pct, formatMoney(Math.abs(worst.value))) };
    }
  }
}

function WarningsBlock({ brief }: { brief: Brief }) {
  return (
    <Block title={c.warnings.title}>
      {brief.warnings.length === 0 ? (
        <p className="tb-brief-ok"><CheckCircle2 aria-hidden="true" />{c.warnings.empty}</p>
      ) : (
        <ul className="tb-brief-w">
          {brief.warnings.map((warning) => {
            const view = warningView(warning, brief.compareDay);
            const Icon = view.icon;
            return (
              <li key={warning.kind}>
                <span className="tb-sev" data-sev={warning.severity}><Icon aria-hidden="true" /></span>
                <span>{view.text}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Block>
  );
}

function BriefBody({ data, recipeCosts, heroSales, today, extras }: Props) {
  const costs = use(recipeCosts);
  const sales = use(heroSales);
  const tablaToday = use(today);
  const more = use(extras);
  const brief = buildDailyBrief({
    today: sales?.today ?? belgradeDateString(),
    sales: sales?.sales ?? [],
    portionCosts: new Map(Object.entries(costs.portionCosts)),
    recipeNames: new Map(costs.recipes.map((recipe) => [recipe.id, recipe.name])),
    target: data.target,
    stockRows: data.stock?.rows ?? null,
    wasteAmount: more?.wasteYesterday ?? null,
    priceChanges: data.priceChanges,
    gap: tablaToday?.gap ?? null,
    draftOrders: data.orders?.nacrt ?? null,
    variance: more?.variance ?? null,
  });
  return (
    <Shell day={dayLabel(brief.day)}>
      <SalesBlock brief={brief} />
      <TopBlock brief={brief} />
      <StockBlock brief={brief} />
      <WarningsBlock brief={brief} />
    </Shell>
  );
}

function BriefFallback() {
  return (
    <Shell day={yesterdayLabel()}>
      {[c.sales.title, c.top.title, c.stock.title, c.warnings.title].map((title) => (
        <Block key={title} title={title}>
          <div className="grid gap-2">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        </Block>
      ))}
    </Shell>
  );
}

/** Jutarnji brief — owner/manager only (gated by the page). */
export function DailyBrief(props: Props) {
  return (
    <Suspense fallback={<BriefFallback />}>
      <BriefBody {...props} />
    </Suspense>
  );
}
