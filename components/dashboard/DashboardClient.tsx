"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, use, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import type { Format } from "@number-flow/react";
import {
  Activity, AlertTriangle, ArrowDown, ArrowUp, Banknote, BellRing, BookOpen, CalendarDays, CheckCircle2, ChevronRight,
  ClipboardList, Flame, Leaf, ListChecks, Lock, PackageCheck, PieChart, Plus, ReceiptText, RefreshCw, Send, ShoppingBasket,
  TrendingDown, TrendingUp, Truck, Users, UtensilsCrossed, Wallet, Warehouse, Zap, type LucideIcon,
} from "lucide-react";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { StatusChip, type StatusTone } from "@/components/ui/Chip";
import { Skeleton } from "@/components/ui/Skeleton";
import RouteError from "@/components/ui/RouteError";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { smoothPath, type ChartPoint } from "@/lib/dashboard/chart-path";
import { foodCostSeries, type FoodCostSeries } from "@/lib/dashboard/hero";
import type { HeroSales } from "@/lib/dashboard/hero-server";
import { changePct, salesKpis, type KpiSeries } from "@/lib/dashboard/kpis";
import type { DashboardData, DashboardRecipeCosts } from "@/lib/dashboard/load";
import type { TablaToday, TablaGap } from "@/lib/dashboard/today";
import { shortDate } from "@/lib/schedule/math";
import { suggestedPrice } from "@/lib/recipes/stats";
import { isOverVenueTarget, venueTargetLabel, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";
import {
  averagePortionCost, overTargetRecipes, type AttentionItem, type PoStatus, type TablaPriceChange, type TablaPurchaseOrder,
  type TablaStock,
} from "@/lib/dashboard/tabla";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, isUnlimited, minPlanFor } from "@/lib/plan/entitlements";
import { queryKeys } from "@/lib/query/keys";
import { useHydratedData } from "@/lib/query/use-hydrated-data";
import { belgradeDateString } from "@/lib/waste/period";
import { cn } from "@/lib/utils/cn";
import { formatMoney, formatPercent } from "@/lib/utils/format";
import type { BriefExtras } from "@/lib/dashboard/brief-server";
import { DailyBrief } from "./DailyBrief";
import { FirstRunChecklist, readDismissed, type FirstRunChecklistStep } from "./FirstRunChecklist";
import { Tooltip } from "@/components/ui/Tooltip";
import styles from "./dashboard.module.css";

export type { DashboardData } from "@/lib/dashboard/load";

export type DashboardClientProps = {
  venueId: string | null;
  recipeCosts: Promise<DashboardRecipeCosts>;
  /** Streams after first paint: last 90 days of recipe_sales (KPI + 7/30/90-day chart). */
  heroSales?: Promise<HeroSales>;
  /** Streams after first paint: today's crew (schedule_load) + the caller's active checklist run. */
  today?: Promise<TablaToday>;
  /** Jutarnji brief extras; null/undefined = brief hidden (cook/chef). */
  brief?: Promise<BriefExtras | null> | null;
};

const copy = sr.dashboard.tabla;
const checklistCopy = sr.onboarding.checklist;
const empty = Promise.resolve(null);
// SVGs set `color: var(--accent)` in CSS; attributes use currentColor so the theme drives them.
const ACCENT = "currentColor";
const pctNumber = new Intl.NumberFormat("sr-Latn-RS", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const din = (value: number) => `${formatMoney(value)} din`;
const isoDay = (iso: string) => shortDate(belgradeDateString(new Date(iso)));

// ---------------------------------------------------------------------------
// Card primitives
// ---------------------------------------------------------------------------

function Card({ title, icon: Icon, count, link, footer, children, className, label, badge }: {
  title?: string;
  icon?: LucideIcon;
  count?: number | null;
  link?: { href: string; label: string };
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  label?: string;
  badge?: string;
}) {
  return (
    <section className={cn("tb-cd", className)} aria-label={label ?? title}>
      {title ? (
        <div className="tb-cd-h">
          <h2>
            {Icon ? <span className="tb-ic" aria-hidden="true"><Icon /></span> : null}
            {title}
            {typeof count === "number" && count > 0 ? <span className="tb-count">{count}</span> : null}
            {badge ? <span className={styles.badge}>{badge}</span> : null}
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

function CardFallback({ rows = 3 }: { rows?: number }) {
  return (
    <div className="tb-cd" aria-hidden="true">
      <div className="tb-cd-h"><Skeleton className="h-5 w-40" /></div>
      <div className="tb-cd-b grid gap-2">
        {Array.from({ length: rows }, (_, row) => <Skeleton key={row} className="h-11 w-full" />)}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header — greeting, date · venue, one-line summary, refresh + primary action
// ---------------------------------------------------------------------------

function TablaHeader({ data }: { data: DashboardData }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const h = copy.header;
  const entitlements = getEntitlements(data.plan);
  const venues = isUnlimited(entitlements.maxLocations) && data.venueCount > 1 ? h.venues(data.venueCount) : null;
  const meta = [data.todayLabel, data.venueName, venues].filter(Boolean).join(" · ");
  const attention = data.attention.length;
  /* SaleModal lives inside Skladište (StockWorkspace); the CTA opens it there. */
  const primary = data.recipeCount === 0
    ? { href: "/recipes", label: copy.actions.newRecipe, icon: Plus }
    : { href: "/skladiste?prodaja=1", label: copy.saleCta, icon: ReceiptText };
  const PrimaryIcon = primary.icon;
  return (
    <header className={styles.header} aria-labelledby="tabla-title">
      <div className={styles.headMain}>
        <p className={styles.eyebrow}>
          <CalendarDays aria-hidden="true" />
          <span className="tabular-nums">{meta}</span>
        </p>
        <h1 id="tabla-title" className={styles.title}>
          {data.greeting}, <span className={styles.name}>{data.firstName}</span>
        </h1>
        <p className={styles.summary} data-tone={attention > 0 ? "warn" : "ok"}>
          <span className={styles.summaryDot} aria-hidden="true" />
          {attention > 0 ? h.summaryAttention(attention) : h.summaryClear}
        </p>
      </div>
      <div className={styles.headActions}>
        <button
          type="button"
          className={cn("focus-ring", styles.refresh)}
          onClick={() => startRefresh(() => router.refresh())}
          disabled={refreshing}
          aria-busy={refreshing}
        >
          <RefreshCw aria-hidden="true" data-spin={refreshing || undefined} />
          <span>{refreshing ? h.refreshing : h.refresh}</span>
        </button>
        <Link href={primary.href} className={cn("focus-ring", styles.cta)}>
          <PrimaryIcon aria-hidden="true" />
          {primary.label}
        </Link>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// KPI cards — label, value (count-up), delta vs the previous 7 days, sparkline, one hint line
// ---------------------------------------------------------------------------

/** good: null = neutral (cost going up is not good or bad on its own). */
type KpiDelta = { text: string; dir: "up" | "down"; good: boolean | null; vs: string };

/** Rolls up from 0 after mount so the numbers land when the Tabla opens (NumberFlow honours reduced motion). */
function KpiNumber({ value, format }: { value: number; format?: Format }) {
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(value), [value]);
  return <AnimatedNumber value={shown} format={format} />;
}

function Sparkline({ values }: { values: readonly (number | null)[] }) {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length < 2 || numbers.every((value) => value === 0)) return null;
  const W = 120, H = 32;
  // Scaled to the series' own range so a 2% week-on-week move is still visible.
  const min = Math.min(...numbers);
  const span = Math.max(...numbers) - min || 1;
  const step = W / Math.max(1, values.length - 1);
  const points: ChartPoint[] = [];
  values.forEach((value, index) => {
    if (value !== null) points.push({ x: index * step, y: H - 2 - ((value - min) / span) * (H - 4) });
  });
  const line = smoothPath(points);
  const first = points[0]!, last = points[points.length - 1]!;
  return (
    <svg className={styles.spark} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${line} L${last.x},${H} L${first.x},${H} Z`} className={styles.sparkArea} />
      <path d={line} className={styles.sparkLine} />
    </svg>
  );
}

function Kpi({ href, label, icon: Icon, value, format, unit, hint, delta, tone, progress, spark }: {
  href: string;
  label: string;
  icon: LucideIcon;
  /** null = no data yet ("—"). */
  value: number | null;
  format?: Format;
  unit?: string;
  hint?: ReactNode;
  delta?: KpiDelta;
  tone?: "bad" | "accent";
  /** 0–1 share drawn as a bar under the value. */
  progress?: number;
  spark?: readonly (number | null)[];
}) {
  return (
    <Link href={href} className={cn("tp-kpi focus-ring", tone === "bad" && "tp-kpi-bad")} data-tone={tone}>
      <span className={styles.kpiTop}>
        <span className="tp-kpi-l">{label}</span>
        <span className={styles.kpiIcon} aria-hidden="true"><Icon /></span>
      </span>
      <span className={styles.kpiRow}>
        <span className="tp-kpi-v tabular-nums">
          {value === null ? "—" : <KpiNumber value={value} format={format} />}
          {value !== null && unit ? <small>{unit}</small> : null}
        </span>
        {delta ? (
          <span className={styles.delta} data-good={delta.good === null ? undefined : String(delta.good)}>
            {delta.dir === "up" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
            {delta.text}
            <span className="sr-only"> {delta.vs}</span>
          </span>
        ) : null}
      </span>
      {spark && value !== null ? <Sparkline values={spark} /> : null}
      {progress !== undefined ? (
        <svg className={styles.meter} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="4" rx="2" className={styles.meterTrack} />
          <rect width={Math.round(Math.min(1, Math.max(0, progress)) * 100)} height="4" rx="2" fill="currentColor" />
        </svg>
      ) : null}
      {hint ? <span className="tp-kpi-h">{hint}</span> : null}
    </Link>
  );
}

function KpiFallback() {
  return (
    <div className="tp-kpi" aria-hidden="true">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-6 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

function relDelta(series: KpiSeries, goodWhenUp: boolean | null): KpiDelta | undefined {
  const diff = changePct(series.current, series.previous);
  if (diff === null || Math.abs(diff) < 0.05) return undefined;
  return {
    text: `${diff > 0 ? "+" : "−"}${pctNumber.format(Math.abs(diff))}%`,
    dir: diff > 0 ? "up" : "down",
    good: goodWhenUp === null ? null : (diff > 0) === goodWhenUp,
    vs: copy.money.vsPrev,
  };
}

/** Prihod, trošak namirnica (din and %), bruto marža — last 7 sale days vs the 7 before, from recipe_sales only. */
function SalesKpis({ target, recipeCosts, heroSales }: {
  target: VenueFoodCostTarget;
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
}) {
  const { portionCosts } = use(recipeCosts);
  const sales = use(heroSales);
  const k = useMemo(() => salesKpis({
    sales: sales?.sales ?? [],
    portionCosts: new Map(Object.entries(portionCosts)),
    today: sales?.today ?? belgradeDateString(new Date()),
  }), [portionCosts, sales]);
  const m = copy.money;
  const costed = k.pct.current !== null || k.pct.previous !== null;
  const noData = !k.hasSales ? m.noSales : m.noCost;
  const money = { maximumFractionDigits: 0 } satisfies Format;

  const pct = k.pct.current;
  const diff = pct !== null && k.pct.previous !== null ? pct - k.pct.previous : null;
  const pctDelta: KpiDelta | undefined = diff !== null && Math.abs(diff) >= 0.05
    ? { text: `${diff > 0 ? "+" : "−"}${pctNumber.format(Math.abs(diff))} p.p.`, dir: diff > 0 ? "up" : "down", good: diff < 0, vs: copy.kpi.vsLastWeek }
    : undefined;
  const over = pct !== null && isOverVenueTarget(pct, target);
  const targetLabel = venueTargetLabel(target);

  return (
    <>
      <Kpi
        href="/uvoz"
        label={m.revenue}
        icon={Banknote}
        tone="accent"
        value={k.hasSales ? k.revenue.current : null}
        format={money}
        unit="din"
        delta={relDelta(k.revenue, true)}
        spark={k.revenue.values}
        hint={k.hasSales ? m.prev(din(k.revenue.previous)) : m.noSales}
      />
      <Kpi
        href="/recipes"
        label={m.cost}
        icon={ShoppingBasket}
        value={costed ? k.cost.current : null}
        format={money}
        unit="din"
        delta={costed ? relDelta(k.cost, null) : undefined}
        spark={k.cost.values}
        hint={costed ? m.prev(din(k.cost.previous)) : noData}
      />
      <Kpi
        href="/recipes"
        label={copy.kpi.foodCost}
        icon={PieChart}
        value={pct}
        format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
        unit={pct === null ? undefined : "%"}
        tone={over ? "bad" : undefined}
        delta={pctDelta}
        spark={k.pct.values}
        hint={pct === null ? (k.hasSales ? noData : copy.kpi.noSales7) : over ? copy.kpi.foodCostOver(targetLabel) : copy.kpi.foodCostHint(targetLabel)}
      />
      <Kpi
        href="/recipes"
        label={m.margin}
        icon={Wallet}
        value={costed ? k.margin.current : null}
        format={money}
        unit="din"
        delta={costed ? relDelta(k.margin, true) : undefined}
        spark={k.margin.values}
        hint={!costed ? noData : k.coverage !== null && k.coverage < 0.995 ? m.coverage(formatPercent(k.coverage * 100, { fractionDigits: 0 })) : m.costBasis}
      />
    </>
  );
}

function AvgPortionKpi({ recipeCosts }: { recipeCosts: Promise<DashboardRecipeCosts> }) {
  const { recipes, portionCosts } = use(recipeCosts);
  const avg = averagePortionCost(recipes, new Map(Object.entries(portionCosts)));
  return (
    <Kpi
      href="/recipes"
      label={copy.kpi.avgPortion}
      icon={UtensilsCrossed}
      value={avg ? avg.average : null}
      format={{ maximumFractionDigits: avg && Math.abs(avg.average) < 1 ? 2 : 0 }}
      unit={avg ? "din" : undefined}
      hint={avg ? `${copy.kpi.recipes(avg.count)} · ${copy.kpi.mostExpensive(avg.mostExpensive.name)}` : copy.kpi.noRecipeCost}
    />
  );
}

function RecipeCountKpi({ data }: { data: DashboardData }) {
  const entitlements = getEntitlements(data.plan);
  const count = data.recipeCount;
  const capped = !isUnlimited(entitlements.maxRecipes) && count !== null;
  return (
    <Kpi
      href="/recipes"
      label={copy.kpi.recipeCount}
      icon={ClipboardList}
      value={count}
      progress={capped ? count / entitlements.maxRecipes : undefined}
      hint={capped ? copy.kpi.recipeCap(count, entitlements.maxRecipes) : copy.kpi.recipesInBase}
    />
  );
}

function IngredientCountKpi({ data }: { data: DashboardData }) {
  return <Kpi href="/ingredients" label={copy.kpi.ingredientCount} icon={Leaf} value={data.ingredientCount} hint={copy.kpi.ingredientsInBase} />;
}

function StockKpi({ stock }: { stock: TablaStock }) {
  return (
    <Kpi
      href="/skladiste"
      label={copy.kpi.stockLow}
      icon={Warehouse}
      value={stock.rows.length}
      tone={stock.critCount > 0 ? "bad" : undefined}
      hint={stock.critCount > 0 ? copy.kpi.critical(stock.critCount) : copy.kpi.trackedUnlimited(stock.tracked)}
    />
  );
}

function OrdersKpi({ orders }: { orders: NonNullable<DashboardData["orders"]> }) {
  const k = copy.kpi;
  return (
    <Kpi
      href="/purchase-orders"
      label={k.openOrders}
      icon={Truck}
      value={orders.open}
      hint={`${orders.nacrt} ${k.drafts(orders.nacrt)} · ${orders.poslato} ${k.awaiting(orders.poslato)}`}
    />
  );
}

// ---------------------------------------------------------------------------
// Chart — ingredient cost (orange, left axis) + trošak namirnica % (blue, right axis)
// ---------------------------------------------------------------------------

type ChartDays = 7 | 30 | 90;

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

function ChartSvg({ series, target, days }: { series: FoodCostSeries; target: VenueFoodCostTarget; days: ChartDays }) {
  const W = 760, H = 280, pl = 52, pr = 44, pt = 16, pb = 30;
  const iw = W - pl - pr, ih = H - pt - pb, n = series.days.length;
  const maxCost = niceCeil(Math.max(...series.days.map((day) => day.cost)) / 4) * 4;
  const pcts = series.days.map((day) => day.pct).filter((pct): pct is number => pct !== null);
  const fmax = Math.max(40, Math.ceil(Math.max(...pcts, target.max) / 10) * 10);
  const y1 = (value: number) => pt + ih - (value / maxCost) * ih;
  const y2 = (value: number) => pt + ih - (value / fmax) * ih;
  const step = iw / Math.max(1, n - 1);
  const bottom = pt + ih;
  const points = series.days.map((day, index) => ({ x: pl + step * index, day }));
  const costLine = smoothPath(points.map(({ x, day }) => ({ x, y: y1(day.cost) })));
  // Days without sales have no % — the line breaks there instead of dropping to 0.
  const pctRuns: ChartPoint[][] = [];
  let run: ChartPoint[] = [];
  for (const { x, day } of points) {
    if (day.pct === null) {
      if (run.length) pctRuns.push(run);
      run = [];
    } else run.push({ x, y: y2(day.pct) });
  }
  if (run.length) pctRuns.push(run);
  const area = (line: string, from: number, to: number) => `${line} L${to},${bottom} L${from},${bottom} Z`;
  const labelEvery = days === 7 ? 1 : days === 30 ? 5 : 15;
  const showDot = (current: boolean) => days !== 90 || current;
  return (
    <svg className="tb-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={copy.chart.aria(days)}>
      <defs>
        <linearGradient id="tabla-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ACCENT} stopOpacity="0.22" />
          <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
        </linearGradient>
      </defs>
      {Array.from({ length: 5 }, (_, index) => {
        const value = (maxCost * index) / 4;
        return (
          <g key={`c${index}`}>
            <line x1={pl} x2={W - pr} y1={y1(value)} y2={y1(value)} className={styles.cGrid} />
            <text x={pl - 8} y={y1(value) + 4} textAnchor="end">{axisMoney(value)}</text>
            <text x={W - pr + 8} y={y1(value) + 4}>{`${Math.round((fmax * index) / 4)}%`}</text>
          </g>
        );
      })}
      <path d={area(costLine, pl, points[n - 1]!.x)} fill="url(#tabla-area)" />
      {pctRuns.map((segment) => (
        <path key={segment[0]!.x} d={smoothPath(segment)} fill="none" className={styles.cPct} strokeWidth="2" strokeLinecap="round" />
      ))}
      <path d={costLine} fill="none" stroke={ACCENT} className={styles.cLine} strokeWidth="2.5" strokeLinecap="round" pathLength={1} />
      {points.map(({ x, day }, index) => (
        <g key={day.day}>
          {day.pct !== null && showDot(day.current) ? (
            <circle cx={x} cy={y2(day.pct)} r={days === 7 ? 3.5 : 2.5} className={cn(styles.cPct, styles.cPctDot)} strokeWidth="2" />
          ) : null}
          {showDot(day.current) ? (
            <circle cx={x} cy={y1(day.cost)} r={days === 7 ? 4 : day.current ? 4 : 2.5} fill={ACCENT} className={styles.cDot} strokeWidth="2" />
          ) : null}
          {index % labelEvery === 0 || day.current ? (
            <text x={x} y={H - 8} textAnchor={days === 7 ? "middle" : index === 0 ? "start" : day.current ? "end" : "middle"} className={day.current ? styles.cNow : undefined}>{day.label}</text>
          ) : null}
          {/* Hover target: native tooltip with the day's numbers. */}
          <rect x={x - step / 2} y={pt} width={step} height={ih} fill="transparent" className={styles.cHit}>
            <title>{`${day.label}: ${din(day.cost)} · ${day.pct === null ? "—" : formatPercent(day.pct)}`}</title>
          </rect>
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
  const [days, setDays] = useState<ChartDays>(7);
  const c = copy.chart;
  const option = (value: ChartDays, label: string) =>
    value === 7 || entitlements.foodCostVariance ? (
      <button key={value} type="button" className="focus-ring" aria-pressed={days === value} onClick={() => setDays(value)}>{label}</button>
    ) : (
      <Tooltip key={value} content={c.locked30}>
        <button type="button" className="focus-ring" aria-pressed="false" aria-disabled="true">
          <Lock aria-hidden="true" />{label}
        </button>
      </Tooltip>
    );
  return (
    <section className="tb-cd" aria-labelledby="tabla-chart-title">
      <div className="tb-cd-h">
        <h2 id="tabla-chart-title"><span className="tb-ic" aria-hidden="true"><TrendingUp /></span>{c.title}</h2>
        <div className="tb-seg2" role="group" aria-label={c.period}>
          {option(7, c.days7)}
          {option(30, c.days30)}
          {option(90, c.days90)}
        </div>
      </div>
      <div className="tb-cd-b tb-chart">
        <div className="tb-lgd">
          <span><i className={styles.lgCost} />{c.legendCost}</span>
          <span><i className={styles.lgPct} />{c.legendPct}</span>
        </div>
        <Suspense fallback={<Skeleton className="aspect-[760/280] w-full" />}>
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
  days: ChartDays;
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
        <ChartSvg key={days} series={series} target={target} days={days} />
      ) : (
        <div className="tb-chart-empty">
          <CardEmpty icon={TrendingUp} text={c.empty} />
        </div>
      )}
      <div className="tb-chart-sum">
        <div><span>{c.sumCost}</span><b>{series.hasSales ? din(series.cost) : "—"}</b></div>
        <div><span>{c.sumRevenue}</span><b>{series.hasSales ? din(series.revenue) : "—"}</b></div>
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

// ---------------------------------------------------------------------------
// Alerts (Zahteva pažnju) — Kritično / Upozorenje / Info; the empty state is the "resolved" state
// ---------------------------------------------------------------------------

type Severity = "crit" | "warn" | "info";
type AttentionRow = { key: string; severity: Severity; icon: LucideIcon; title: string; hint: string; href: string; action: string };

function attentionRow(item: AttentionItem, index: number, usedIn: Record<string, string> = {}): AttentionRow {
  const a = copy.attention;
  const key = `${item.kind}-${index}`;
  switch (item.kind) {
    case "stockGone":
      return { key, severity: "crit", icon: AlertTriangle, title: a.gone(item.name), hint: a.goneHint(usedIn[item.name] ?? null), href: "/skladiste", action: a.act.restock };
    case "stockUnderShift":
      return { key, severity: "crit", icon: AlertTriangle, title: a.underShift(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste", action: a.act.restock };
    case "stockBelowMin":
      return { key, severity: "warn", icon: Warehouse, title: a.belowMin(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste", action: a.act.restock };
    case "priceUp":
      return {
        key,
        severity: "info",
        icon: TrendingUp,
        title: a.priceUp(item.change.name, formatPercent(item.change.changePct)),
        hint: a.priceUpHint(formatMoney(item.change.before), formatMoney(item.change.now), item.change.unit, item.change.date),
        href: "/ingredients",
        action: a.act.review,
      };
    case "recipeCap":
      return { key, severity: "info", icon: Lock, title: a.recipeCap(item.used, item.max), hint: a.recipeCapHint, href: "/premium#plan-starter", action: a.act.upgrade };
  }
}

/** Order: crit stock → worst over-target recipe → schedule gap → other warn → info (PO awaiting receipt last); max 5. */
function attentionRows(data: DashboardData, worst: AttentionRow | null, gap: TablaGap | null, usedIn?: Record<string, string>): AttentionRow[] {
  const base = data.attention.map((item, index) => attentionRow(item, index, usedIn));
  const gapRow: AttentionRow | null = gap
    ? { key: "gap", severity: "warn", icon: CalendarDays, title: gap.title, hint: gap.text, href: "/raspored", action: copy.attention.act.open }
    : null;
  const awaiting = data.orders?.recent.find((order) => order.status === "poslato");
  const po: AttentionRow | null = awaiting ? {
    key: `po-${awaiting.id}`,
    severity: "info",
    icon: Truck,
    title: copy.attention.poAwaiting(awaiting.number),
    hint: [awaiting.supplierName ?? copy.orders.noSupplier, copy.orders.sent(isoDay(awaiting.sentAt ?? awaiting.createdAt))].join(" · "),
    href: `/purchase-orders/${awaiting.id}`,
    action: copy.attention.act.open,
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
    <Card
      title={copy.attention.title}
      icon={BellRing}
      count={rows.length}
      link={{ href: "/notifications", label: copy.attention.all }}
    >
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
                  <span className="tb-att-t">
                    <span className={styles.sevLabel} data-sev={row.severity}>{copy.severity[row.severity]}</span>
                    <b>{row.title}</b>
                    <small>{row.hint}</small>
                  </span>
                  {/* design-01: a verb pill per row; the whole row stays one link. */}
                  <span className={styles.act} data-sev={row.severity}>{row.action}<ChevronRight aria-hidden="true" /></span>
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
    action: copy.attention.act.review,
  } : null;
  return <AttentionList rows={attentionRows(data, worst, gap, usedIn)} />;
}

// ---------------------------------------------------------------------------
// Operations — low stock, purchase orders, today's crew, recent activity
// ---------------------------------------------------------------------------

function StockCard({ stock }: { stock: TablaStock }) {
  const rows = stock.rows.slice(0, 5);
  return (
    <Card title={copy.kpi.stockLow} icon={Warehouse} count={stock.rows.length} link={{ href: "/skladiste", label: copy.stock.link }}>
      {rows.length === 0 ? (
        <CardEmpty icon={CheckCircle2} tone="ok" text={copy.stock.emptyLow} />
      ) : (
        <ul className={styles.rows}>
          {rows.map((row) => (
            <li key={row.name} className={styles.row}>
              <span className={styles.rowMain}>
                <b>{row.name}</b>
                <small className="tabular-nums">{copy.attention.onHand(row.qty, row.min)}</small>
                {/* SVG attributes, not inline style: the CSP blocks style attributes. */}
                <svg className={styles.level} viewBox="0 0 100 4" preserveAspectRatio="none" role="img" aria-label={copy.level(Math.round(row.level))}>
                  <rect width="100" height="4" rx="2" className={styles.meterTrack} />
                  <rect width={Math.max(3, Math.min(100, row.level))} height="4" rx="2" data-sev={row.status} />
                </svg>
              </span>
              <span className={styles.sevLabel} data-sev={row.status}>
                {row.gone ? copy.stock.none : copy.severity[row.status]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const PO_TONE: Record<PoStatus, StatusTone> = { nacrt: "neutral", poslato: "warn", primljeno: "ok" };

function orderDate(order: TablaPurchaseOrder): string {
  const o = copy.orders;
  if (order.status === "primljeno" && order.receivedAt) return o.received(isoDay(order.receivedAt));
  if (order.status === "poslato" && order.sentAt) return o.sent(isoDay(order.sentAt));
  return o.created(isoDay(order.createdAt));
}

function OrdersCard({ orders }: { orders: NonNullable<DashboardData["orders"]> }) {
  const o = copy.orders;
  const rows = orders.recent.slice(0, 5);
  return (
    <Card title={o.title} icon={Truck} count={orders.open} link={{ href: "/purchase-orders", label: o.all }}>
      {rows.length === 0 ? (
        <CardEmpty icon={Truck} text={o.empty} />
      ) : (
        <ul className={styles.rows}>
          {rows.map((order) => (
            <li key={order.id}>
              <Link href={`/purchase-orders/${order.id}`} className={cn("focus-ring", styles.row)}>
                <span className={styles.rowMain}>
                  <b><span className="tabular-nums">#{order.number}</span> · {order.supplierName ?? o.noSupplier}</b>
                  <small className="tabular-nums">{o.items(order.itemCount)} · {orderDate(order)}</small>
                </span>
                <StatusChip tone={PO_TONE[order.status]} dot>{o.status[order.status]}</StatusChip>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("");
}

function CrewCard({ today }: { today: Promise<TablaToday> }) {
  const state = use(today);
  const crew = state?.crew;
  if (!crew) return null;
  const s = copy.shifts;
  const run = state.run;
  return (
    <Card
      title={s.title}
      icon={Users}
      count={crew.people.length}
      link={{ href: "/raspored", label: s.link }}
      footer={run ? (
        <Link href="/shift" className={cn("focus-ring", styles.runLink)}>
          <ListChecks aria-hidden="true" />
          <span className="tabular-nums">{s.run(run.name, run.done, run.total)}</span>
          <svg className={styles.runBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
            <rect width="100" height="4" rx="2" className={styles.meterTrack} />
            <rect width={run.total ? Math.round((run.done / run.total) * 100) : 0} height="4" rx="2" fill="currentColor" />
          </svg>
        </Link>
      ) : undefined}
    >
      {crew.people.length === 0 ? (
        <CardEmpty icon={CalendarDays} text={s.empty} />
      ) : (
        <ul className={styles.rows}>
          {crew.people.slice(0, 6).map((person) => (
            <li key={`${person.id}-${person.code}`} className={styles.row}>
              <span className="tb-av" aria-hidden="true">{initials(person.name)}</span>
              <span className={styles.rowMain}>
                <b>{person.name}</b>
                <small>{person.role}</small>
              </span>
              <span className={styles.shift}>
                <span className="tb-code" data-code={person.code}>{person.code}</span>
                <small className="tabular-nums">{person.time}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

type ActivityEvent = { key: string; at: string; title: string; meta: string; href: string; icon: LucideIcon; tone: "accent" | "ok" | "info" | "warn" };

/** dd.mm.yyyy → yyyy-mm-dd so price changes sort with ISO timestamps. */
function isoFromSr(date: string): string {
  const [day, month, year] = date.split(".");
  return `${year}-${month}-${day}`;
}

function activityEvents(orders: TablaPurchaseOrder[], prices: TablaPriceChange[]): ActivityEvent[] {
  const a = copy.activity;
  const events: ActivityEvent[] = [];
  for (const order of orders) {
    const supplier = order.supplierName ?? copy.orders.noSupplier;
    const href = `/purchase-orders/${order.id}`;
    events.push({ key: `${order.id}-c`, at: order.createdAt, title: a.poCreated(order.number), meta: `${supplier} · ${isoDay(order.createdAt)}`, href, icon: ClipboardList, tone: "info" });
    if (order.sentAt) events.push({ key: `${order.id}-s`, at: order.sentAt, title: a.poSent(order.number), meta: `${supplier} · ${isoDay(order.sentAt)}`, href, icon: Send, tone: "accent" });
    if (order.receivedAt) events.push({ key: `${order.id}-r`, at: order.receivedAt, title: a.poReceived(order.number), meta: `${supplier} · ${isoDay(order.receivedAt)}`, href, icon: PackageCheck, tone: "ok" });
  }
  for (const change of prices) {
    events.push({
      key: `p-${change.ingredientId}`,
      // Price dates carry no time of day; noon keeps them after that morning's orders.
      at: `${isoFromSr(change.date)}T12:00:00`,
      title: a.price(change.name, formatPercent(change.changePct, { signed: true })),
      meta: `${formatMoney(change.before)} → ${formatMoney(change.now)} din/${change.unit} · ${change.date.slice(0, 6)}`,
      href: "/ingredients",
      icon: change.changePct > 0 ? TrendingUp : TrendingDown,
      tone: change.changePct > 0 ? "warn" : "ok",
    });
  }
  return events.sort((x, y) => y.at.localeCompare(x.at)).slice(0, 6);
}

function ActivityCard({ orders, prices }: { orders: TablaPurchaseOrder[]; prices: TablaPriceChange[] }) {
  const events = activityEvents(orders, prices);
  return (
    <Card title={copy.activity.title} icon={Activity}>
      {events.length === 0 ? (
        <CardEmpty icon={Activity} text={copy.activity.empty} />
      ) : (
        <ol className={styles.timeline}>
          {events.map((event) => {
            const Icon = event.icon;
            return (
              <li key={event.key}>
                <Link href={event.href} className={cn("focus-ring", styles.event)}>
                  <span className={styles.eventIcon} data-tone={event.tone} aria-hidden="true"><Icon /></span>
                  <span className={styles.rowMain}>
                    <b>{event.title}</b>
                    <small className="tabular-nums">{event.meta}</small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Brze akcije (design-01, under the brief)
// ---------------------------------------------------------------------------

function QuickActionsCard() {
  const items: { href: string; label: string; icon: LucideIcon }[] = [
    { href: "/recipes", label: copy.actions.newRecipe, icon: Plus },
    { href: "/raspored", label: copy.actions.weekSchedule, icon: CalendarDays },
    { href: "/trebovanje", label: copy.actions.request, icon: ClipboardList },
    { href: "/normativi", label: copy.actions.accountingNorms, icon: BookOpen },
  ];
  return (
    <Card title={copy.quickActionsLabel} icon={Zap}>
      <nav aria-label={copy.quickActionsLabel} className={cn("tb-cd-b", styles.qaGrid)}>
        {items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={cn("focus-ring", styles.qaTile)}>
            <span className={styles.qaIcon} aria-hidden="true"><Icon /></span>
            <span>{label}</span>
          </Link>
        ))}
      </nav>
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

  const [setupDismissed, setSetupDismissed] = useState(false);
  useEffect(() => setSetupDismissed(readDismissed()), []);
  // "cost" resolves async; leaving it out keeps set-up venues from flashing into setup mode.
  const setupMode = !setupDismissed && !loadError && checklistSteps.some((step) => step.id !== "cost" && !step.done);

  const alerts = (
    <Suspense fallback={<AttentionList rows={attentionRows(data, null, null)} />}>
      <AttentionWithRecipes data={data} recipeCosts={recipeCosts} today={today} />
    </Suspense>
  );
  const hasActivity = data.orders !== null || data.priceChanges !== null;

  return (
    <div className={styles.dashboard}>
      <OfflineCacheSeeder recipes={recipes} ingredients={ingredients} templates={templates} />
      <TablaHeader data={data} />
      <div className="grid gap-4 empty:hidden">
        <FirstRunChecklist steps={checklistSteps} onDismiss={() => setSetupDismissed(true)} />
        {loadError ? <RouteError message={sr.listStates.dashboard.error} /> : null}
      </div>

      {/* Until the first steps are done the Tabla shows only them. */}
      {setupMode ? null : <>

      <section className={styles.metrics} aria-label={copy.kpiLabel}>
        <Suspense fallback={<><KpiFallback /><KpiFallback /><KpiFallback /><KpiFallback /></>}>
          <SalesKpis target={data.target} recipeCosts={recipeCosts} heroSales={heroSales} />
        </Suspense>
      </section>

      <section className={styles.ops} aria-label={copy.opsKpiLabel}>
        <Suspense fallback={<KpiFallback />}>
          <AvgPortionKpi recipeCosts={recipeCosts} />
        </Suspense>
        <RecipeCountKpi data={data} />
        <IngredientCountKpi data={data} />
        {data.stock ? <StockKpi stock={data.stock} /> : null}
        {data.orders ? <OrdersKpi orders={data.orders} /> : null}
      </section>

      {/* Chart (+ alerts under it when the brief takes the right column). */}
      <div className={styles.main}>
        <div className={styles.col}>
          <ChartCard data={data} recipeCosts={recipeCosts} heroSales={heroSales} />
          {brief ? alerts : null}
        </div>
        <div className={styles.col}>
          {brief ? <>
            <DailyBrief data={data} recipeCosts={recipeCosts} heroSales={heroSales} today={today} extras={brief} />
            <QuickActionsCard />
          </> : alerts}
        </div>
      </div>

      <div className={styles.widgets}>
        {data.stock ? <StockCard stock={data.stock} /> : null}
        {data.orders ? <OrdersCard orders={data.orders} /> : null}
        <Suspense fallback={<CardFallback rows={4} />}>
          <CrewCard today={today} />
        </Suspense>
        {hasActivity ? <ActivityCard orders={data.orders?.recent ?? []} prices={data.priceChanges ?? []} /> : null}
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
      </>}
    </div>
  );
}
