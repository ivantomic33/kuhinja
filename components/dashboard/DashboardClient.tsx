"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState, type MouseEvent, type ReactNode } from "react";
import {
  AlertTriangle, BellRing, Calculator, CalendarDays, CheckCircle2, ChevronRight, ClipboardList, Droplets, Flame,
  FileText, Lock, PackagePlus, Plus, ReceiptText, ShieldCheck, Star, Trash2, TrendingUp, Truck, Upload, Users, Warehouse,
  type LucideIcon,
} from "lucide-react";
import { usePlanUi } from "@/components/plan/PlanProvider";
import { LockChip } from "@/components/plan/LockChip";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import RouteError from "@/components/ui/RouteError";
import { StatusChip } from "@/components/ui/Chip";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { foodCostHero, foodCostSeries, type FoodCostSeries } from "@/lib/dashboard/hero";
import type { HeroSales } from "@/lib/dashboard/hero-server";
import type { DashboardData, DashboardRecipeCosts } from "@/lib/dashboard/load";
import type { TablaCrew, TablaGap, TablaToday } from "@/lib/dashboard/today";
import { shortDate } from "@/lib/schedule/math";
import { suggestedPrice } from "@/lib/recipes/stats";
import { gaugeGeometry, isOverVenueTarget, venueTargetLabel, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";
import {
  averagePortionCost,
  overTargetRecipes,
  type AttentionItem,
  type TablaStock,
} from "@/lib/dashboard/tabla";
import { sr } from "@/lib/i18n/sr";
import { getEntitlements, isUnlimited, minPlanFor, type EntitlementFlag, type PlanId } from "@/lib/plan/entitlements";
import { queryKeys } from "@/lib/query/keys";
import { useHydratedData } from "@/lib/query/use-hydrated-data";
import { belgradeDateString } from "@/lib/waste/period";
import { cn } from "@/lib/utils/cn";
import { formatMoney, formatPercent } from "@/lib/utils/format";
import type { BriefExtras } from "@/lib/dashboard/brief-server";
import { DailyBrief } from "./DailyBrief";
import { FirstRunChecklist, type FirstRunChecklistStep } from "./FirstRunChecklist";
import { Tooltip } from "@/components/ui/Tooltip";
import styles from "./dashboard.module.css";

export type { DashboardData } from "@/lib/dashboard/load";

export type DashboardClientProps = {
  venueId: string | null;
  recipeCosts: Promise<DashboardRecipeCosts>;
  /** Streams after first paint: last 31 days of recipe_sales (hero + 7/30-day chart). */
  heroSales?: Promise<HeroSales>;
  /** Streams after first paint: today's crew (schedule_load) + the caller's active checklist run. */
  today?: Promise<TablaToday>;
  /** Jutarnji brief extras; null/undefined = brief hidden (cook/chef). */
  brief?: Promise<BriefExtras | null> | null;
};

// Cards that get the cursor glow (styles in dashboard.module.css).

const copy = sr.dashboard.tabla;
const checklistCopy = sr.onboarding.checklist;
const empty = Promise.resolve(null);

// ---------------------------------------------------------------------------
// Card primitives (app mockup .cd / .cd-h / .cd-b / .cd-f / .tl)
// ---------------------------------------------------------------------------

function Card({ title, icon: Icon, count, link, footer, children, className, label }: {
  title?: string;
  icon?: LucideIcon;
  count?: number | null;
  link?: { href: string; label: string };
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section className={cn("tb-cd", className)} aria-label={label ?? title}>
      {title ? (
        <div className="tb-cd-h">
          <h2>
            {Icon ? <span className="tb-ic" aria-hidden="true"><Icon /></span> : null}
            {title}
            {typeof count === "number" && count > 0 ? <span className="tb-count">{count}</span> : null}
          </h2>
          {link ? <TextLink href={link.href}>{link.label}</TextLink> : null}
        </div>
      ) : null}
      {children}
      {footer ? <div className="tb-cd-f">{footer}</div> : null}
    </section>
  );
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="tb-tl focus-ring">
      {children}
      <ChevronRight aria-hidden="true" />
    </Link>
  );
}

function CardEmpty({ icon: Icon, title, text, action, tone }: { icon: LucideIcon; title?: string; text: ReactNode; action?: ReactNode; tone?: "ok" }) {
  return (
    <div className="tb-empty" data-tone={tone}>
      <Icon aria-hidden="true" />
      {title ? <b>{title}</b> : null}
      <p className="m-0">{text}</p>
      {action}
    </div>
  );
}

function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="tb-cd-b grid gap-2">
      {Array.from({ length: rows }, (_, row) => <Skeleton key={row} className="h-11 w-full" />)}
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("");
}

// ---------------------------------------------------------------------------
// Header + quick actions
// ---------------------------------------------------------------------------

function TablaHeader({ data }: { data: DashboardData }) {
  const entitlements = getEntitlements(data.plan);
  const noRecipes = data.recipeCount === 0;
  return (
    <PageHeader
      title={`${data.greeting}, ${data.firstName}`}
      lead={[
        <span key="date" className="inline-flex items-center gap-2"><CalendarDays className="size-4 text-accent" aria-hidden="true" />{data.todayLabel}</span>,
        data.venueName,
        isUnlimited(entitlements.maxLocations) && data.venueCount > 1 ? copy.subtitleVenues(data.venueCount) : null,
      ]}
      primary={
        /* SaleModal lives inside Skladište (StockWorkspace); the CTA opens it there. */
        <Link
          href={noRecipes ? "/recipes" : "/skladiste?prodaja=1"}
          className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-accent px-5 font-semibold text-text-on-accent no-underline hover:bg-accent-hover"
        >
          {noRecipes ? <Plus className="size-4" aria-hidden="true" /> : <ReceiptText className="size-4" aria-hidden="true" />}
          {noRecipes ? copy.actions.newRecipe : copy.saleCta}
        </Link>
      }
    />
  );
}

function ActionTile({ href, icon: Icon, label, badge, onClick, lockedPlan }: {
  href: string;
  icon: LucideIcon;
  label: string;
  badge?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /** Lowest plan that unlocks the tile; the target page shows its own upgrade panel. */
  lockedPlan?: PlanId | null;
}) {
  return (
    <Link href={href} className={cn(styles.action, "focus-ring", lockedPlan && "text-text-2")} onClick={onClick}>
      <span className={styles.actionIcon} aria-hidden="true">{lockedPlan ? <Lock /> : <Icon />}</span>
      <span>{label}</span>
      {badge ? <span className="tb-count tabular-nums">{badge}</span> : null}
      {lockedPlan ? <LockChip plan={lockedPlan} /> : null}
    </Link>
  );
}

function QuickActions({ plan, recipeCount }: { plan: PlanId; recipeCount: number | null }) {
  const { showFreeLimit } = usePlanUi();
  const entitlements = getEntitlements(plan);
  const capped = !isUnlimited(entitlements.maxRecipes);
  const atCap = capped && recipeCount !== null && recipeCount >= entitlements.maxRecipes;
  const lock = (flag: EntitlementFlag) => (entitlements[flag] ? null : minPlanFor(flag) ?? "pro");
  const onNewRecipe = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!atCap) return;
    event.preventDefault();
    showFreeLimit("FREE_LIMIT_RECIPES");
  };
  return (
    <nav aria-label={copy.quickActionsLabel} className={styles.actions}>
      <ActionTile href="/skladiste" icon={PackagePlus} label={copy.actions.restock} />
      <ActionTile href="/shift" icon={ClipboardList} label={copy.actions.startPrep} />
      <ActionTile
        href="/recipes"
        icon={Plus}
        label={copy.actions.newRecipe}
        onClick={onNewRecipe}
        badge={capped && recipeCount !== null ? `${recipeCount}/${entitlements.maxRecipes}` : undefined}
      />
      <ActionTile href="/otpad" icon={Trash2} label={copy.actions.writeOff} lockedPlan={lock("wasteLog")} />
      <ActionTile href="/purchase-orders" icon={Truck} label={copy.actions.newPurchaseOrder} lockedPlan={lock("purchaseOrders")} />
      <ActionTile href="/raspored" icon={CalendarDays} label={copy.actions.weekSchedule} lockedPlan={lock("scheduling")} />
      <ActionTile href="/uvoz?izvor=kasa" icon={Upload} label={copy.actions.posImport} lockedPlan={lock("posImport")} />
      <ActionTile href="/recenzije" icon={Star} label={copy.actions.reviews} lockedPlan={lock("reviewAlerts")} />
      <ActionTile href="/normativi" icon={FileText} label={copy.actions.accountingNorms} lockedPlan={lock("accountingNorms")} />
      <ActionTile href="/haccp" icon={ShieldCheck} label={copy.actions.haccp} lockedPlan={lock("haccp")} />
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Row 1 — hero (decision 7, D19) + Zahteva pažnju; row 2 — KPI strip
// ---------------------------------------------------------------------------

const heroTime = new Intl.DateTimeFormat("sr-Latn", { timeZone: "Europe/Belgrade", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const pctNumber = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function HeroShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="tb-cd tb-hero" aria-labelledby="tabla-hero-label">
      <h2 className="tb-hero-lbl" id="tabla-hero-label">
        <span className="tb-ic" aria-hidden="true"><ReceiptText /></span>
        {label}
      </h2>
      {children}
    </section>
  );
}

function FoodCostHeroCard({ data, recipeCosts, heroSales }: {
  data: DashboardData;
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
}) {
  const { portionCosts } = use(recipeCosts);
  const sales = use(heroSales);
  const h = copy.hero;
  const hero = sales
    ? foodCostHero({ sales: sales.sales, portionCosts: new Map(Object.entries(portionCosts)), today: sales.today, target: data.target })
    : null;
  if (!hero || hero.pct === null) {
    const noRecipes = data.recipeCount === 0;
    return (
      <HeroShell label={h.emptyLabel}>
        <div className="flex flex-1 flex-col items-start justify-center gap-2">
          {noRecipes ? <h3 className="m-0 text-base font-semibold">{h.firstRecipeTitle}</h3> : null}
          <p className="m-0 max-w-[38ch] text-sm leading-relaxed text-text-2">{noRecipes ? h.firstRecipeBody : h.emptyBody}</p>
          <Link href={noRecipes ? "/recipes" : "/skladiste?prodaja=1"} className="tb-btn focus-ring mt-3">
            {noRecipes ? <Plus aria-hidden="true" /> : <ReceiptText aria-hidden="true" />}
            {noRecipes ? copy.actions.newRecipe : copy.saleCta}
          </Link>
        </div>
      </HeroShell>
    );
  }
  const gauge = gaugeGeometry(data.target, hero.pct);
  const tone = hero.chip?.tone === "bad" ? "warn" : hero.chip?.tone === "info" ? "info" : "ok";
  return (
    <HeroShell label={hero.label}>
      <div className="tb-hero-big">
        <b>{pctNumber.format(hero.pct)}<small>%</small></b>
        {hero.chip ? <StatusChip tone={tone}>{hero.chip.text}</StatusChip> : null}
      </div>
      <div aria-hidden="true">
        {/* SVG attributes instead of inline styles: CSP blocks style="" on first paint. */}
        <svg className={styles.gauge} viewBox="0 0 100 10" preserveAspectRatio="none">
          <defs>
            <linearGradient id="tabla-gauge" x1="0" x2="1">
              <stop offset="0" stopColor="#22c55e" stopOpacity="0.35" />
              <stop offset="0.55" stopColor="#f59e0b" stopOpacity="0.35" />
              <stop offset="1" stopColor="#ef4444" stopOpacity="0.45" />
            </linearGradient>
          </defs>
          <rect x="0" y="3" width="100" height="4" rx="2" fill="url(#tabla-gauge)" />
          <rect x={gauge.bandLeft} y="2" width={gauge.bandWidth} height="6" rx="1.5" fill="rgb(34 197 94 / 35%)" stroke="rgb(34 197 94 / 75%)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {gauge.marker !== null ? <rect x={Math.min(98.8, Math.max(0, gauge.marker - 0.6))} y="0" width="1.2" height="10" rx="0.6" fill="#fafafa" /> : null}
        </svg>
        <div className="tb-gauge-l">
          <span>20%</span>
          <span>{h.target(venueTargetLabel(data.target))}</span>
          <span>45%</span>
        </div>
      </div>
      <dl className="tb-kv">
        <div><dt>{h.cost}</dt><dd>{`${formatMoney(hero.cost)} din`}</dd></div>
        <div><dt>{h.revenue}</dt><dd>{`${formatMoney(hero.revenue)} din`}</dd></div>
        <div><dt>{h.week}</dt><dd>{hero.weekPct === null ? "—" : formatPercent(hero.weekPct)}</dd></div>
      </dl>
      {hero.lastAt ? (
        <p className="tb-foot">
          {h.footnote(shortDate(hero.saleDate), heroTime.format(new Date(hero.lastAt)), formatMoney(hero.portions, { fractionDigits: 0 }))}
        </p>
      ) : null}
    </HeroShell>
  );
}

function HeroFallback() {
  return (
    <HeroShell label={copy.hero.emptyLabel}>
      <Skeleton className="h-13 w-40" />
      <Skeleton className="h-2 w-full" />
      <Skeleton className="h-14 w-full" />
    </HeroShell>
  );
}

function Kpi({ href, label, icon: Icon, value, unit, hint, tone, lockedPlan, progress }: {
  href: string;
  label: string;
  icon: LucideIcon;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "bad";
  lockedPlan?: PlanId;
  /** 0–1 share drawn as a bar under the value. */
  progress?: number;
}) {
  return (
    <Link href={href} className={cn("tp-kpi focus-ring", tone === "bad" && "tp-kpi-bad", lockedPlan && "tp-kpi-muted")}>
      <span className={styles.kpiTop}>
        <span className="tp-kpi-l">{label}</span>
        <span className="tb-ic" aria-hidden="true"><Icon /></span>
      </span>
      <span className="tp-kpi-v tabular-nums">{value}{unit ? <small>{unit}</small> : null}</span>
      {progress !== undefined ? (
        <svg className={styles.meter} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="4" rx="2" fill="rgb(255 255 255 / 7%)" />
          <rect width={Math.round(Math.min(1, Math.max(0, progress)) * 100)} height="4" rx="2" fill="currentColor" />
        </svg>
      ) : null}
      {hint || lockedPlan ? (
        <span className="tp-kpi-h">
          {hint}
          {lockedPlan ? <LockChip plan={lockedPlan} /> : null}
        </span>
      ) : null}
    </Link>
  );
}

function AvgPortionKpi({ recipeCosts }: { recipeCosts: Promise<DashboardRecipeCosts> }) {
  const { recipes, portionCosts } = use(recipeCosts);
  const avg = averagePortionCost(recipes, new Map(Object.entries(portionCosts)));
  return (
    <Kpi
      href="/recipes"
      label={copy.kpi.avgPortion}
      icon={Calculator}
      value={avg ? formatMoney(avg.average) : "—"}
      unit={avg ? "din" : undefined}
      hint={avg ? `${copy.kpi.recipes(avg.count)} · ${copy.kpi.mostExpensive(avg.mostExpensive.name)}` : copy.kpi.noRecipeCost}
    />
  );
}

function KpiFallback() {
  return (
    <div className="tp-kpi">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

function StockKpi({ plan, stock }: { plan: PlanId; stock: TablaStock | null }) {
  const entitlements = getEntitlements(plan);
  if (!entitlements.stockAlerts) {
    return (
      <Kpi
        href="/skladiste"
        label={copy.kpi.stockLow}
        icon={Warehouse}
        lockedPlan={minPlanFor("stockAlerts") ?? "pro"}
        value={copy.kpi.stockLocked}
      />
    );
  }
  const count = stock?.rows.length ?? null;
  const gone = stock?.rows.filter((row) => row.gone).length ?? 0;
  return (
    <Kpi
      href="/skladiste"
      label={copy.kpi.stockLow}
      icon={Warehouse}
      tone={count ? "bad" : undefined}
      value={count === null ? "—" : count}
      unit={count === null ? undefined : copy.kpi.items(count)}
      progress={stock && stock.tracked > 0 && count !== null ? count / stock.tracked : undefined}
      hint={stock ? (
        <>
          {gone > 0 ? <StatusChip tone="bad">{copy.kpi.gone(gone)}</StatusChip> : null}
          <span>{copy.kpi.trackedUnlimited(stock.tracked)}</span>
        </>
      ) : undefined}
    />
  );
}

function OrdersKpi({ plan, orders }: { plan: PlanId; orders: DashboardData["orders"] }) {
  const entitlements = getEntitlements(plan);
  if (!entitlements.purchaseOrders) {
    return (
      <Kpi
        href="/purchase-orders"
        label={copy.kpi.orders}
        icon={Truck}
        lockedPlan={minPlanFor("purchaseOrders") ?? "pro"}
        value={copy.kpi.ordersLocked}
      />
    );
  }
  return (
    <Kpi
      href="/purchase-orders"
      label={copy.kpi.openOrders}
      icon={Truck}
      value={orders ? orders.open : "—"}
      hint={orders ? (
        <span><b>{orders.nacrt}</b>{` ${copy.kpi.drafts(orders.nacrt)} · `}<b>{orders.poslato}</b>{` ${copy.kpi.awaiting(orders.poslato)}`}</span>
      ) : undefined}
    />
  );
}

function ShiftsKpi({ plan, today }: { plan: PlanId; today: Promise<TablaToday> }) {
  const entitlements = getEntitlements(plan);
  const data = use(today);
  if (!entitlements.scheduling) {
    return (
      <Kpi
        href="/raspored"
        label={copy.kpi.shiftsToday}
        icon={Users}
        lockedPlan={minPlanFor("scheduling") ?? "pro"}
        value={copy.kpi.shiftsLocked}
      />
    );
  }
  const crew = data?.crew ?? null;
  return (
    <Kpi
      href="/raspored"
      label={copy.kpi.shiftsToday}
      icon={Users}
      value={crew ? crew.people.length : "—"}
      unit={crew ? copy.kpi.employees(crew.people.length) : undefined}
      hint={crew && crew.codes.length > 0 ? (
        crew.codes.map(({ code, count }) => (
          <span key={code} className="inline-flex items-center gap-1.5">
            <span className="tb-code" data-code={code}>{code}</span><b>{count}</b>
          </span>
        ))
      ) : crew ? copy.kpi.nobodyToday : undefined}
    />
  );
}

// ---------------------------------------------------------------------------
// Row 3 — chart (7/30 dana) + Recepti iznad cilja
// ---------------------------------------------------------------------------

function niceCeil(value: number): number {
  if (!(value > 0)) return 1000;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= value) return step * power;
  }
  return 10 * power;
}

function axisMoney(value: number): string {
  if (value === 0) return "0";
  return value >= 1000 ? `${formatMoney(value / 1000, { fractionDigits: value % 1000 === 0 ? 0 : 1 })}k` : formatMoney(value);
}

function ChartSvg({ series, target, days }: { series: FoodCostSeries; target: VenueFoodCostTarget; days: 7 | 30 }) {
  const W = 760, H = 230, pl = 48, pr = 44, pt = 14, pb = 28;
  const iw = W - pl - pr, ih = H - pt - pb, n = series.days.length;
  const maxCost = niceCeil(Math.max(...series.days.map((day) => day.cost)) / 4) * 4;
  const pcts = series.days.map((day) => day.pct).filter((pct): pct is number => pct !== null);
  const fmin = Math.min(24, Math.floor(Math.min(...pcts, target.min) / 4) * 4);
  const fmax = Math.max(40, Math.ceil(Math.max(...pcts, target.max) / 4) * 4);
  const y1 = (value: number) => pt + ih - (value / maxCost) * ih;
  const y2 = (value: number) => pt + ih - ((value - fmin) / (fmax - fmin)) * ih;
  const bw = iw / n, barW = Math.min(44, bw * 0.6);
  const points = series.days.map((day, index) => ({ x: pl + bw * index + bw / 2, day }));
  const segments: string[][] = [];
  let run: string[] = [];
  for (const { x, day } of points) {
    if (day.pct === null) {
      if (run.length) segments.push(run);
      run = [];
    } else run.push(`${x},${y2(day.pct)}`);
  }
  if (run.length) segments.push(run);
  const pctTicks = Array.from({ length: 5 }, (_, index) => fmin + ((fmax - fmin) * index) / 4);
  const labelEvery = days === 7 ? 1 : 5;
  return (
    <svg className="tb-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={copy.chart.aria(days)}>
      {Array.from({ length: 5 }, (_, index) => {
        const value = (maxCost * index) / 4;
        return (
          <g key={`c${index}`}>
            <line x1={pl} x2={W - pr} y1={y1(value)} y2={y1(value)} stroke="rgb(255 255 255 / 6%)" />
            <text x={pl - 8} y={y1(value) + 4} textAnchor="end">{axisMoney(value)}</text>
          </g>
        );
      })}
      {pctTicks.map((value) => <text key={`p${value}`} x={W - pr + 8} y={y2(value) + 4}>{`${Math.round(value)}%`}</text>)}
      <rect x={pl} width={iw} y={y2(target.max)} height={y2(target.min) - y2(target.max)} fill="rgba(34,197,94,.07)" />
      <line x1={pl} x2={W - pr} y1={y2(target.max)} y2={y2(target.max)} stroke="rgba(34,197,94,.45)" strokeDasharray="4 4" />
      {points.map(({ x, day }, index) => (
        <g key={day.day}>
          {day.cost > 0 ? (
            <rect x={x - barW / 2} y={y1(day.cost)} width={barW} height={pt + ih - y1(day.cost)} rx={days === 7 ? 4 : 2} fill="#ff6b35" fillOpacity={day.current ? 0.9 : 0.4} />
          ) : null}
          {index % labelEvery === 0 || day.current ? (
            <text x={x} y={H - 8} textAnchor="middle" fill={day.current ? "#fafafa" : undefined}>{day.label}</text>
          ) : null}
        </g>
      ))}
      {segments.map((segment) => (
        <polyline key={segment[0]} points={segment.join(" ")} fill="none" stroke="#fafafa" strokeWidth="2" strokeLinejoin="round" />
      ))}
      {points.map(({ x, day }) => day.pct === null ? null : (
        <g key={`d${day.day}`}>
          <circle cx={x} cy={y2(day.pct)} r={day.current ? 4.5 : 3} fill={isOverVenueTarget(day.pct, target) ? "#f59e0b" : "#22c55e"} stroke="#16161a" strokeWidth="2" />
          {days === 7 ? <text x={x} y={y2(day.pct) - 10} textAnchor="middle" fill="#d4d4d8">{pctNumber.format(day.pct)}</text> : null}
        </g>
      ))}
    </svg>
  );
}

function ChartCard({ data, recipeCosts, heroSales }: {
  data: DashboardData;
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
}) {
  const entitlements = getEntitlements(data.plan);
  const [days, setDays] = useState<7 | 30>(7);
  const c = copy.chart;
  const seg = (
    <div className="tb-seg2" role="group" aria-label={c.period}>
      <button type="button" className="focus-ring" aria-pressed={days === 7} onClick={() => setDays(7)}>{c.days7}</button>
      {entitlements.foodCostVariance ? (
        <button type="button" className="focus-ring" aria-pressed={days === 30} onClick={() => setDays(30)}>{c.days30}</button>
      ) : (
        <Tooltip content={c.locked30}>
          <button type="button" className="focus-ring" aria-pressed="false" aria-disabled="true">
            <Lock aria-hidden="true" />{c.days30}
          </button>
        </Tooltip>
      )}
    </div>
  );
  return (
    <section className="tb-cd" aria-labelledby="tabla-chart-title">
      <div className="tb-cd-h">
        <h2 id="tabla-chart-title"><span className="tb-ic" aria-hidden="true"><TrendingUp /></span>{c.title}</h2>
        {seg}
      </div>
      <div className="tb-cd-b tb-chart">
        <div className="tb-lgd">
          <span><i className="bg-accent" />{c.legendCost}</span>
          <span><i className="bg-neutral-200" />{c.legendPct}</span>
          <span><i className="bg-green-500/50" />{copy.hero.target(venueTargetLabel(data.target))}</span>
        </div>
        <Suspense fallback={<Skeleton className="aspect-[760/230] w-full" />}>
          <ChartBody recipeCosts={recipeCosts} heroSales={heroSales} target={data.target} days={days} />
        </Suspense>
      </div>
    </section>
  );
}

function ChartBody({ recipeCosts, heroSales, target, days }: {
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
  target: VenueFoodCostTarget;
  days: 7 | 30;
}) {
  const { portionCosts } = use(recipeCosts);
  const sales = use(heroSales);
  const c = copy.chart;
  const series = useMemo(
    () => foodCostSeries({
      sales: sales?.sales ?? [],
      portionCosts: new Map(Object.entries(portionCosts)),
      today: sales?.today ?? belgradeDateString(new Date()),
      days,
    }),
    [days, portionCosts, sales],
  );
  return (
    <>
      {series.hasSales ? (
        <ChartSvg series={series} target={target} days={days} />
      ) : (
        <div className="tb-chart-empty">
          <CardEmpty icon={TrendingUp} text={c.empty} />
        </div>
      )}
      <div className="tb-chart-sum">
        <div><span>{c.sumCost}</span><b>{series.hasSales ? `${formatMoney(series.cost)} din` : "—"}</b></div>
        <div><span>{c.sumRevenue}</span><b>{series.hasSales ? `${formatMoney(series.revenue)} din` : "—"}</b></div>
        <div>
          <span>{c.sumPct}</span>
          <b className={series.pct !== null && isOverVenueTarget(series.pct, target) ? "tb-warn" : undefined}>
            {series.pct === null ? "—" : formatPercent(series.pct)}
          </b>
        </div>
      </div>
    </>
  );
}

type AttentionRow = { key: string; severity: "crit" | "warn" | "info"; icon: LucideIcon; title: string; hint: string; href: string };

function attentionRow(item: AttentionItem, index: number, usedIn: Record<string, string> = {}): AttentionRow {
  const a = copy.attention;
  const key = `${item.kind}-${index}`;
  switch (item.kind) {
    case "stockGone":
      return { key, severity: "crit", icon: AlertTriangle, title: a.gone(item.name), hint: a.goneHint(usedIn[item.name] ?? null), href: "/skladiste" };
    case "stockUnderShift":
      return { key, severity: "crit", icon: AlertTriangle, title: a.underShift(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste" };
    case "stockBelowMin":
      return { key, severity: "warn", icon: Warehouse, title: a.belowMin(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste" };
    case "priceUp":
      return {
        key,
        severity: "info",
        icon: TrendingUp,
        title: a.priceUp(item.change.name, formatPercent(item.change.changePct)),
        hint: a.priceUpHint(formatMoney(item.change.before), formatMoney(item.change.now), item.change.unit, item.change.date),
        href: "/ingredients",
      };
    case "recipeCap":
      return { key, severity: "info", icon: Lock, title: a.recipeCap(item.used, item.max), hint: a.recipeCapHint, href: "/premium#plan-starter" };
  }
}

/** Mockup order: crit stock → worst over-target recipe → schedule gap → other warn → info (PO awaiting receipt last); max 5. */
function attentionRows(data: DashboardData, worst: AttentionRow | null, gap: TablaGap | null, usedIn?: Record<string, string>): AttentionRow[] {
  const base = data.attention.map((item, index) => attentionRow(item, index, usedIn));
  const gapRow: AttentionRow | null = gap ? { key: "gap", severity: "warn", icon: CalendarDays, title: gap.title, hint: gap.text, href: "/raspored" } : null;
  const awaiting = data.orders?.recent.find((order) => order.status === "poslato");
  const po: AttentionRow | null = awaiting ? {
    key: `po-${awaiting.id}`,
    severity: "info",
    icon: Truck,
    title: copy.attention.poAwaiting(awaiting.number),
    hint: [awaiting.supplierName ?? copy.orders.noSupplier, copy.orders.sent(shortDate(belgradeDateString(new Date(awaiting.sentAt ?? awaiting.createdAt))))].join(" · "),
    href: `/purchase-orders/${awaiting.id}`,
  } : null;
  const rows = [
    ...base.filter((row) => row.severity === "crit"),
    ...(worst ? [worst] : []),
    ...(gapRow ? [gapRow] : []),
    ...base.filter((row) => row.severity === "warn"),
    ...base.filter((row) => row.severity === "info"),
    ...(po ? [po] : []),
  ];
  return rows.slice(0, 5);
}

function AttentionList({ rows }: { rows: AttentionRow[] }) {
  return (
    <Card title={copy.attention.title} icon={BellRing} count={rows.length} className="h-full">
      {rows.length === 0 ? (
        <CardEmpty icon={CheckCircle2} tone="ok" text={copy.attention.empty} />
      ) : (
        <ul className="tb-att">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <li key={row.key}>
                <Link href={row.href} className="focus-ring">
                  <span className="tb-sev" data-sev={row.severity}><Icon aria-hidden="true" /></span>
                  <span className="tb-att-t"><b>{row.title}</b><small>{row.hint}</small></span>
                  <span className="tb-att-go"><ChevronRight aria-hidden="true" /></span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function AttentionWithRecipes({ data, recipeCosts, today }: { data: DashboardData; recipeCosts: Promise<DashboardRecipeCosts>; today: Promise<TablaToday> }) {
  const { recipes, portionCosts, usedIn } = use(recipeCosts);
  const gap = use(today)?.gap ?? null;
  const entitlements = getEntitlements(data.plan);
  const top = entitlements.foodCostAlarm ? overTargetRecipes(recipes, new Map(Object.entries(portionCosts)), data.target).rows[0] : undefined;
  const suggestion = top ? suggestedPrice(top.portionCost, data.target) : null;
  const worst: AttentionRow | null = top ? {
    key: `fc-${top.recipeId}`,
    severity: "warn",
    icon: Flame,
    title: copy.attention.foodCost(top.recipeName, formatPercent(top.foodCostPct)),
    hint: copy.attention.foodCostHint(venueTargetLabel(data.target), suggestion === null ? null : formatMoney(suggestion)),
    href: `/recipes/${top.recipeId}?focus=food-cost`,
  } : null;
  return <AttentionList rows={attentionRows(data, worst, gap, usedIn)} />;
}

// ---------------------------------------------------------------------------
// Row 3/4 — Recepti iznad cilja / Zalihe ispod minimuma / Smene danas
// ---------------------------------------------------------------------------

function OverTargetCard({ data, recipeCosts }: { data: DashboardData; recipeCosts: Promise<DashboardRecipeCosts> }) {
  const entitlements = getEntitlements(data.plan);
  const o = copy.overTarget;
  if (!entitlements.foodCostAlarm) {
    return (
      <Card title={o.title} icon={Flame} link={{ href: "/recipes", label: o.link }} footer={<><span>{o.lockedTitle}</span><LockChip plan={minPlanFor("foodCostAlarm") ?? "pro"} /></>}>
        <CardEmpty icon={Lock} text={o.lockedBody} />
      </Card>
    );
  }
  return (
    <Suspense fallback={<Card title={o.title} icon={Flame} link={{ href: "/recipes", label: o.link }}><CardSkeleton /></Card>}>
      <OverTargetBody data={data} recipeCosts={recipeCosts} />
    </Suspense>
  );
}

function OverTargetBody({ data, recipeCosts }: { data: DashboardData; recipeCosts: Promise<DashboardRecipeCosts> }) {
  const { recipes, portionCosts } = use(recipeCosts);
  const over = overTargetRecipes(recipes, new Map(Object.entries(portionCosts)), data.target);
  const o = copy.overTarget;
  return (
    <Card title={o.title} icon={Flame} count={over.overCount} link={{ href: "/recipes", label: o.link }}>
      {over.rows.length === 0 ? (
        <CardEmpty
          icon={recipes.length > 0 && over.missingSellPrices ? AlertTriangle : Flame}
          text={recipes.length === 0 ? o.noRecipes : over.missingSellPrices ? sr.dashboard.foodCostAlarm.needSellPrice : sr.dashboard.foodCostAlarm.allOk}
        />
      ) : (
        <ul className="tb-lst">
          {over.rows.slice(0, 4).map((row) => {
            const suggestion = suggestedPrice(row.portionCost, data.target);
            return (
              <li key={row.recipeId}>
                <Link href={`/recipes/${row.recipeId}?focus=food-cost`} className="focus-ring">
                  <span className="tb-nm">
                    <b>{row.recipeName}</b>
                    <small className="tabular-nums">{o.line(formatMoney(row.portionCost), formatMoney(row.sellingPriceNet))}</small>
                  </span>
                  <span className="tb-r">
                    <b className={row.foodCostPct > data.target.max + 6 ? "tb-crit" : "tb-warn"}>{formatPercent(row.foodCostPct)}</b>
                    {suggestion !== null ? <small>{o.suggestion(formatMoney(suggestion))}</small> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function StockCard({ plan, stock, trebovanjeCount }: { plan: PlanId; stock: TablaStock | null; trebovanjeCount: number | null }) {
  const entitlements = getEntitlements(plan);
  const early = entitlements.stockAlerts;
  const rows = stock?.rows ?? [];
  const s = copy.stock;
  // D26 / P §4.2: same number as the Trebovanje nav badge (ispod minimuma + nestalo + zahtevi).
  const listCount = trebovanjeCount ?? rows.length;
  const footer = !early ? (
    <><span>{s.lockedFooter}</span><LockChip plan={minPlanFor("stockAlerts") ?? "pro"} /></>
  ) : listCount > 0 ? (
    /* D26: Trebovanje footer → /trebovanje, counted by sharedTrebovanjeCount like the nav badge. */
    <><span>{s.requestFooter(listCount)}</span><TextLink href="/trebovanje">{s.requestOpen}</TextLink></>
  ) : undefined;
  return (
    <Card title={early ? copy.kpi.stockLow : copy.kpi.stockGone} icon={Warehouse} count={rows.length} link={{ href: "/skladiste", label: s.link }} footer={footer}>
      {stock === null ? (
        <CardEmpty icon={Droplets} text={sr.listStates.dashboard.unavailable} />
      ) : rows.length === 0 ? (
        <CardEmpty icon={Droplets} text={early ? s.emptyLow : s.emptyGone} />
      ) : (
        <ul className="tb-lst">
          {rows.slice(0, 4).map((row) => (
            <li key={row.name}>
              <span className="tb-nm">
                <b>{row.name}</b>
                <small>
                  {row.gone ? s.none
                    : row.remainingShifts !== null ? s.shifts(formatMoney(row.remainingShifts, { fractionDigits: 1 }))
                      : row.status === "crit" ? s.underShift
                        : s.min(row.min)}
                </small>
              </span>
              <span className="tb-r">
                <b className={row.status === "crit" ? "tb-crit" : "tb-warn"}>{row.qty}</b>
                <small>{s.min(row.min)}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ShiftsCard({ plan, today }: { plan: PlanId; today: Promise<TablaToday> }) {
  const entitlements = getEntitlements(plan);
  const c = copy.shifts;
  if (!entitlements.scheduling) {
    return (
      <Card title={c.title} icon={Users} link={{ href: "/raspored", label: c.link }} footer={<><span>{c.lockedBody}</span><LockChip plan={minPlanFor("scheduling") ?? "pro"} /></>}>
        <CardEmpty icon={Lock} text={c.lockedEmpty} />
      </Card>
    );
  }
  return (
    <Suspense fallback={<Card title={c.title} icon={Users} link={{ href: "/raspored", label: c.link }}><CardSkeleton /></Card>}>
      <ShiftsBody today={today} />
    </Suspense>
  );
}

function CrewList({ crew }: { crew: TablaCrew }) {
  return (
    <ul className="tb-lst">
      {crew.people.slice(0, 5).map((person) => (
        <li key={`${person.id}-${person.code}`}>
          <span className="tb-av" aria-hidden="true">{initials(person.name)}</span>
          <span className="tb-nm"><b>{person.name}</b><small>{person.role}</small></span>
          <span className="tb-r inline-flex items-center gap-2">
            <span className="tb-code" data-code={person.code}>{person.code}</span>
            {person.time ? <small className="inline">{person.time}</small> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ShiftsBody({ today }: { today: Promise<TablaToday> }) {
  const data = use(today);
  const c = copy.shifts;
  const crew = data?.crew ?? null;
  const run = data?.run ?? null;
  return (
    <Card
      title={c.title}
      icon={Users}
      count={crew?.people.length ?? null}
      link={{ href: "/raspored", label: c.link }}
      footer={<>{run ? <span>{c.run(run.name, run.done, run.total)}</span> : <span />}<TextLink href={run ? `/shift/${run.templateId}` : "/shift"}>{c.shiftLink}</TextLink></>}
    >
      {crew === null ? (
        <CardEmpty icon={Users} text={sr.listStates.dashboard.unavailable} />
      ) : crew.people.length === 0 ? (
        <CardEmpty icon={Users} text={c.empty} />
      ) : (
        <CrewList crew={crew} />
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Page — the grid is identical with and without data; empty states sit inside the cards.
// ---------------------------------------------------------------------------

export function DashboardClient({ venueId, recipeCosts, heroSales = empty, today = empty, brief = null }: DashboardClientProps) {
  const data = useHydratedData<DashboardData>(queryKeys.dashboard(venueId));
  const { plan, recipes, ingredients, templates, onboarding, loadError } = data;
  const entitlements = getEntitlements(plan);
  const [hasRecipeCost, setHasRecipeCost] = useState(false);
  useEffect(() => {
    let active = true;
    void recipeCosts.then((costs) => {
      if (active) setHasRecipeCost(Object.values(costs.portionCosts).some((cost) => cost > 0));
    });
    return () => {
      active = false;
    };
  }, [recipeCosts]);

  const checklistSteps = useMemo<FirstRunChecklistStep[]>(() => {
    const stepCopy = checklistCopy.steps;
    return [
      { id: "ingredient", title: stepCopy.ingredient.title, hint: stepCopy.ingredient.hint, href: "/ingredients", done: onboarding.hasIngredient || ingredients.length > 0 },
      { id: "price", title: stepCopy.price.title, hint: stepCopy.price.hint, href: "/ingredients", done: onboarding.hasPricedIngredient || ingredients.some((row) => row.price > 0) },
      { id: "recipe", title: stepCopy.recipe.title, hint: stepCopy.recipe.hint, href: "/recipes", done: onboarding.hasRecipe || recipes.length > 0 },
      { id: "cost", title: stepCopy.cost.title, hint: stepCopy.cost.hint, href: "/recipes", done: hasRecipeCost },
    ];
  }, [hasRecipeCost, ingredients, onboarding, recipes.length]);

  return (
    <div className={styles.dashboard}>
      <OfflineCacheSeeder recipes={recipes} ingredients={ingredients} templates={templates} />
      <TablaHeader data={data} />
      <QuickActions plan={plan} recipeCount={data.recipeCount} />
      <div className="grid gap-4 empty:hidden">
        <FirstRunChecklist steps={checklistSteps} />
        {loadError ? <RouteError message={sr.listStates.dashboard.error} /> : null}
      </div>

      <section className={styles.metrics} aria-label={copy.kpiLabel}>
        <Suspense fallback={<KpiFallback />}>
          <AvgPortionKpi recipeCosts={recipeCosts} />
        </Suspense>
        <StockKpi plan={plan} stock={data.stock} />
        <OrdersKpi plan={plan} orders={data.orders} />
        <Suspense fallback={<KpiFallback />}>
          <ShiftsKpi plan={plan} today={today} />
        </Suspense>
      </section>

      {brief ? <DailyBrief data={data} recipeCosts={recipeCosts} heroSales={heroSales} today={today} extras={brief} /> : null}

      <div className={styles.operations}>
        <Suspense fallback={<HeroFallback />}>
          <FoodCostHeroCard data={data} recipeCosts={recipeCosts} heroSales={heroSales} />
        </Suspense>
        <Suspense fallback={<AttentionList rows={attentionRows(data, null, null)} />}>
          <AttentionWithRecipes data={data} recipeCosts={recipeCosts} today={today} />
        </Suspense>
      </div>

      <div className={styles.analytics}>
        <ChartCard data={data} recipeCosts={recipeCosts} heroSales={heroSales} />
        <OverTargetCard data={data} recipeCosts={recipeCosts} />
      </div>

      <div className={styles.split}>
        <StockCard plan={plan} stock={data.stock} trebovanjeCount={data.trebovanjeCount ?? null} />
        <ShiftsCard plan={plan} today={today} />
      </div>

      {!entitlements.stockAlerts ? (
        <UsageStrip
          label={copy.upsell.meter}
          title={copy.upsell.title}
          text={copy.upsell.text}
          unlockPlan={minPlanFor("stockAlerts") ?? "pro"}
          used={data.recipeCount ?? undefined}
          max={isUnlimited(entitlements.maxRecipes) ? undefined : entitlements.maxRecipes}
        />
      ) : null}
    </div>
  );
}
