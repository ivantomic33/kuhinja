"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Format } from "@number-flow/react";
import {
  AlertTriangle, ArrowDown, ArrowUp, ArrowUpRight, BellRing, BookOpen, CalendarDays, CheckCircle2, ChevronRight, ClipboardList,
  Flame, Leaf, ListChecks, Lock, PieChart, Plus, ReceiptText, TrendingUp, Truck, UtensilsCrossed, Warehouse,
  type LucideIcon,
} from "lucide-react";
import { OfflineCacheSeeder } from "@/components/offline/OfflineCacheSeeder";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Skeleton } from "@/components/ui/Skeleton";
import RouteError from "@/components/ui/RouteError";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { foodCostPercentFromPrices } from "@/lib/calc/foodcost";
import { foodCostSeries, type FoodCostDay, type FoodCostSeries } from "@/lib/dashboard/hero";
import type { HeroSales } from "@/lib/dashboard/hero-server";
import type { DashboardData, DashboardRecipeCosts } from "@/lib/dashboard/load";
import type { TablaGap, TablaToday } from "@/lib/dashboard/today";
import { shortDate } from "@/lib/schedule/math";
import { suggestedPrice } from "@/lib/recipes/stats";
import { isOverVenueTarget, venueTargetLabel, type VenueFoodCostTarget } from "@/lib/venues/food-cost-target";
import { averagePortionCost, overTargetRecipes, type AttentionItem } from "@/lib/dashboard/tabla";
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

// ---------------------------------------------------------------------------
// Card primitives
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
    <section data-spotlight className={cn("tb-cd fx-spot-border", className)} aria-label={label ?? title}>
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

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

function TablaHero({ data }: { data: DashboardData }) {
  const entitlements = getEntitlements(data.plan);
  const noRecipes = data.recipeCount === 0;
  const actions: { href: string; label: string; icon: LucideIcon; primary?: boolean }[] = [
    /* SaleModal lives inside Skladište (StockWorkspace); the CTA opens it there. */
    noRecipes
      ? { href: "/recipes", label: copy.actions.newRecipe, icon: Plus, primary: true }
      : { href: "/skladiste?prodaja=1", label: copy.saleCta, icon: ReceiptText, primary: true },
    noRecipes
      ? { href: "/ingredients", label: sr.onboarding.checklist.steps.ingredient.title, icon: Leaf }
      : { href: "/recipes", label: copy.actions.newRecipe, icon: Plus },
    { href: "/shift", label: copy.actions.startPrep, icon: ListChecks },
    { href: "/skladiste", label: copy.actions.restock, icon: Warehouse },
  ];
  const venues = isUnlimited(entitlements.maxLocations) && data.venueCount > 1 ? copy.subtitleVenues(data.venueCount) : null;
  const lead = [data.venueName, venues].filter(Boolean).join(" · ");
  return (
    <section data-spotlight className={cn("fx-beam fx-beam-thick", styles.hero)} aria-labelledby="tabla-title">
      <span aria-hidden="true" className={styles.heroAurora} />
      <span aria-hidden="true" className={cn("landing-tiles", styles.heroTiles)} />
      <span aria-hidden="true" className={cn("fx-lamp", styles.heroLamp)}>
        <span className="fx-lamp-glow" />
        <span className="fx-lamp-cone" />
        <span className="fx-lamp-bar" />
      </span>
      <span aria-hidden="true" className={cn("fx-embers", styles.heroLamp)}>
        {Array.from({ length: 14 }, (_, i) => <span key={i} />)}
      </span>
      <span aria-hidden="true" className={cn("fx-hero-grid", styles.heroGrid)} />
      <span aria-hidden="true" className={styles.heroOrb} />
      <span aria-hidden="true" className={cn(styles.heroOrb, styles.heroOrb2)} />
      <div className={styles.heroMain}>
        <p className={cn("landing-enter", styles.livePill)}>
          <span aria-hidden="true" className={cn("landing-ping", styles.liveDot)} />
          <span className="tabular-nums">{data.todayLabel}</span>
        </p>
        <h1 id="tabla-title" className={cn("landing-enter landing-enter-d1", styles.heroTitle)}>
          {data.greeting},{" "}<span className="fx-gradient-text">{data.firstName}</span>
        </h1>
        {lead ? <p className={cn("landing-enter landing-enter-d2", styles.heroLead)}>{lead}</p> : null}
      </div>
      <nav aria-label={copy.quickActionsLabel} className={cn("landing-enter landing-enter-d3", styles.quick)}>
        {actions.map(({ href, label, icon: Icon, primary }) => (
          <Link key={label} href={href} className={cn("focus-ring", styles.quickTile, primary && cn("fx-shine", styles.quickPrimary))}>
            <span className={styles.quickIcon} aria-hidden="true"><Icon /></span>
            <span className={styles.quickLabel}>{label}</span>
            <ArrowUpRight className={styles.quickArrow} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </section>
  );
}

// ---------------------------------------------------------------------------
// KPI row — icon tile, big number, delta + sparkline (only where real history exists)
// ---------------------------------------------------------------------------

function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${29 - ((value - min) / span) * 26}`).join(" ");
  return (
    <svg className={styles.spark} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="tabla-spark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={ACCENT} stopOpacity="0.3" />
          <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,32 ${points} 100,32`} fill="url(#tabla-spark)" />
      <polyline points={points} fill="none" stroke={ACCENT} strokeWidth="1.75" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

type KpiDelta = { text: string; dir: "up" | "down"; good: boolean };

/** Rolls up from 0 after mount so the numbers land when the Tabla opens (NumberFlow honours reduced motion). */
function KpiNumber({ value, format }: { value: number; format?: Format }) {
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(value), [value]);
  return <AnimatedNumber value={shown} format={format} />;
}

/** Donut of the food-cost share of the price (0–100 %) with a tick at the venue's upper target. */
function Gauge({ pct, max }: { pct: number | null; max: number }) {
  const c = 2 * Math.PI * 18;
  const share = pct === null ? 0 : Math.min(100, Math.max(0, pct)) / 100;
  return (
    <svg className={styles.gauge} viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="18" className={styles.gaugeTrack} />
      {share > 0 ? (
        <circle cx="22" cy="22" r="18" className={styles.gaugeFill} strokeDasharray={`${share * c} ${c}`} transform="rotate(-90 22 22)" />
      ) : null}
      <line x1="22" y1="1" x2="22" y2="7" className={styles.gaugeTick} transform={`rotate(${Math.min(100, Math.max(0, max)) * 3.6} 22 22)`} />
    </svg>
  );
}

function Kpi({ href, label, icon: Icon, value, format, unit, hint, delta, spark, tone, progress, gauge }: {
  href: string;
  label: string;
  icon: LucideIcon;
  /** null = no data yet ("—"). */
  value: number | null;
  format?: Format;
  unit?: string;
  hint?: ReactNode;
  delta?: KpiDelta;
  spark?: number[];
  tone?: "bad";
  /** 0–1 share drawn as a bar under the value. */
  progress?: number;
  gauge?: { pct: number | null; max: number };
}) {
  return (
    <Link href={href} data-spotlight className={cn("tp-kpi fx-spot-border focus-ring", tone === "bad" && "tp-kpi-bad")}>
      <span className={styles.kpiOrb} aria-hidden="true" />
      <Icon className={styles.kpiMark} aria-hidden="true" />
      <span className={styles.kpiTop}>
        <span className={styles.kpiIcon} aria-hidden="true"><Icon /></span>
        <span className="tp-kpi-l">{label}</span>
        <ArrowUpRight className={styles.kpiGo} aria-hidden="true" />
      </span>
      <span className="tp-kpi-v fx-stat-value tabular-nums">
        {value === null ? "—" : <KpiNumber value={value} format={format} />}
        {value !== null && unit ? <small>{unit}</small> : null}
        {gauge ? <Gauge pct={gauge.pct} max={gauge.max} /> : null}
      </span>
      {progress !== undefined ? (
        <svg className={styles.meter} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="4" rx="2" className={styles.meterTrack} />
          <rect width={Math.round(Math.min(1, Math.max(0, progress)) * 100)} height="4" rx="2" fill="currentColor" />
        </svg>
      ) : null}
      <span className={cn("tp-kpi-h", styles.kpiFoot)}>
        <span className={styles.kpiNote}>
          {delta ? (
            <span className={styles.delta} data-good={delta.good}>
              {delta.dir === "up" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
              {delta.text}
            </span>
          ) : null}
          {hint ? <span>{hint}</span> : null}
        </span>
        {spark && spark.length > 1 ? <Sparkline values={spark} /> : null}
      </span>
    </Link>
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

function periodPct(days: readonly FoodCostDay[]): number | null {
  let cost = 0;
  let revenue = 0;
  for (const day of days) {
    cost += day.cost;
    revenue += day.revenue;
  }
  return revenue > 0 ? foodCostPercentFromPrices(cost, revenue) : null;
}

/** Trošak namirnica of the last 7 sale days vs the 7 before (p.p.); sparkline = daily % over 14 days. */
function FoodCostKpi({ target, recipeCosts, heroSales }: {
  target: VenueFoodCostTarget;
  recipeCosts: Promise<DashboardRecipeCosts>;
  heroSales: Promise<HeroSales>;
}) {
  const { portionCosts } = use(recipeCosts);
  const sales = use(heroSales);
  const days = foodCostSeries({
    sales: sales?.sales ?? [],
    portionCosts: new Map(Object.entries(portionCosts)),
    today: sales?.today ?? belgradeDateString(new Date()),
    days: 30,
  }).days;
  const pct = periodPct(days.slice(-7));
  const prev = periodPct(days.slice(-14, -7));
  const diff = pct !== null && prev !== null ? pct - prev : null;
  const delta: KpiDelta | undefined = diff !== null && Math.abs(diff) >= 0.05
    ? { text: `${pctNumber.format(Math.abs(diff))} p.p. ${copy.kpi.vsLastWeek}`, dir: diff > 0 ? "up" : "down", good: diff < 0 }
    : undefined;
  return (
    <Kpi
      href="/recipes"
      label={copy.kpi.foodCost}
      icon={PieChart}
      value={pct}
      format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
      unit={pct === null ? undefined : "%"}
      tone={pct !== null && isOverVenueTarget(pct, target) ? "bad" : undefined}
      delta={delta}
      hint={pct === null ? copy.kpi.noSales7 : delta ? undefined : copy.hero.target(venueTargetLabel(target))}
      spark={days.slice(-14).map((day) => day.pct).filter((value): value is number => value !== null)}
      gauge={{ pct, max: target.max }}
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
      hint={capped ? copy.kpi.recipeCap(count, entitlements.maxRecipes) : undefined}
    />
  );
}

function IngredientCountKpi({ data }: { data: DashboardData }) {
  return <Kpi href="/ingredients" label={copy.kpi.ingredientCount} icon={Leaf} value={data.ingredientCount} />;
}

// ---------------------------------------------------------------------------
// Chart — ingredient cost (line, left axis) + trošak namirnica % (dashed, right axis)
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
  const W = 760, H = 250, pl = 48, pr = 44, pt = 16, pb = 28;
  const iw = W - pl - pr, ih = H - pt - pb, n = series.days.length;
  const maxCost = niceCeil(Math.max(...series.days.map((day) => day.cost)) / 4) * 4;
  const pcts = series.days.map((day) => day.pct).filter((pct): pct is number => pct !== null);
  const fmax = Math.max(40, Math.ceil(Math.max(...pcts, target.max) / 10) * 10);
  const y1 = (value: number) => pt + ih - (value / maxCost) * ih;
  const y2 = (value: number) => pt + ih - (value / fmax) * ih;
  const step = iw / Math.max(1, n - 1);
  const points = series.days.map((day, index) => ({ x: pl + step * index, day }));
  const costLine = points.map(({ x, day }) => `${x},${y1(day.cost)}`).join(" ");
  const pctSegments: string[][] = [];
  let run: string[] = [];
  for (const { x, day } of points) {
    if (day.pct === null) {
      if (run.length) pctSegments.push(run);
      run = [];
    } else run.push(`${x},${y2(day.pct)}`);
  }
  if (run.length) pctSegments.push(run);
  const labelEvery = days === 7 ? 1 : days === 30 ? 5 : 15;
  const last = points[n - 1]!;
  const badgeY = Math.max(0, Math.min(pt + ih - 36, y1(last.day.cost) - 46));
  const targetY = y2(target.max);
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
      <line x1={pl} x2={W - pr} y1={targetY} y2={targetY} className={styles.cTarget} strokeDasharray="5 5" />
      <text x={pl + 6} y={targetY - 6} className={styles.cTargetText}>{copy.hero.target(venueTargetLabel(target))}</text>
      <polygon points={`${pl},${pt + ih} ${costLine} ${last.x},${pt + ih}`} fill="url(#tabla-area)" />
      {pctSegments.map((segment) => (
        <polyline key={segment[0]} points={segment.join(" ")} fill="none" className={styles.cPct} strokeWidth="1.5" strokeDasharray="4 4" strokeLinejoin="round" />
      ))}
      <polyline points={costLine} fill="none" stroke={ACCENT} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
      {points.map(({ x, day }, index) => (
        <g key={day.day}>
          {days !== 90 || day.current ? (
            <circle cx={x} cy={y1(day.cost)} r={day.current ? 4.5 : days === 7 ? 3.5 : 2.5} fill={ACCENT} className={styles.cDot} strokeWidth="2" />
          ) : null}
          {index % labelEvery === 0 || day.current ? (
            <text x={x} y={H - 8} textAnchor={index === 0 ? "start" : day.current ? "end" : "middle"} className={day.current ? styles.cNow : undefined}>{day.label}</text>
          ) : null}
          {/* Hover target: native tooltip with the day's numbers. */}
          <rect x={x - step / 2} y={pt} width={step} height={ih} fill="transparent">
            <title>{`${day.label}: ${formatMoney(day.cost)} din · ${day.pct === null ? "—" : formatPercent(day.pct)}`}</title>
          </rect>
        </g>
      ))}
      <g aria-hidden="true">
        <rect x={last.x - 74} y={badgeY} width="66" height="36" rx="6" fill={ACCENT} />
        <text x={last.x - 41} y={badgeY + 15} textAnchor="middle" className={styles.cInk} fontWeight="600">{axisMoney(last.day.cost)}</text>
        <text x={last.x - 41} y={badgeY + 29} textAnchor="middle" className={styles.cInk}>{last.day.pct === null ? "—" : formatPercent(last.day.pct)}</text>
      </g>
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
    <section data-spotlight className="tb-cd fx-spot-border" aria-labelledby="tabla-chart-title">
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
          <span><i className={styles.lgTarget} />{copy.hero.target(venueTargetLabel(data.target))}</span>
        </div>
        <Suspense fallback={<Skeleton className="aspect-[760/250] w-full" />}>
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
        <ChartSvg series={series} target={target} days={days} />
      ) : (
        <div className="tb-chart-empty">
          {/* Ghost line so the empty chart still looks alive. */}
          <svg className={styles.ghost} viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 92 C 40 88, 60 60, 100 66 S 160 96, 200 70 S 260 30, 300 44 S 360 70, 400 28" />
          </svg>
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

// ---------------------------------------------------------------------------
// Alerts (Zahteva pažnju)
// ---------------------------------------------------------------------------

type AttentionRow = { key: string; severity: "crit" | "warn" | "info"; icon: LucideIcon; title: string; hint: string; href: string; badge: string };

function attentionRow(item: AttentionItem, index: number, usedIn: Record<string, string> = {}): AttentionRow {
  const a = copy.attention;
  const key = `${item.kind}-${index}`;
  switch (item.kind) {
    case "stockGone":
      return { key, severity: "crit", icon: AlertTriangle, title: a.gone(item.name), hint: a.goneHint(usedIn[item.name] ?? null), href: "/skladiste", badge: a.badge.gone };
    case "stockUnderShift":
      return { key, severity: "crit", icon: AlertTriangle, title: a.underShift(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste", badge: a.badge.underShift };
    case "stockBelowMin":
      return { key, severity: "warn", icon: Warehouse, title: a.belowMin(item.name), hint: a.onHand(item.qty, item.min), href: "/skladiste", badge: a.badge.belowMin };
    case "priceUp":
      return {
        key,
        severity: "info",
        icon: TrendingUp,
        title: a.priceUp(item.change.name, formatPercent(item.change.changePct)),
        hint: a.priceUpHint(formatMoney(item.change.before), formatMoney(item.change.now), item.change.unit, item.change.date),
        href: "/ingredients",
        badge: a.badge.priceUp,
      };
    case "recipeCap":
      return { key, severity: "info", icon: Lock, title: a.recipeCap(item.used, item.max), hint: a.recipeCapHint, href: "/premium#plan-starter", badge: a.badge.recipeCap };
  }
}

/** Order: crit stock → worst over-target recipe → schedule gap → other warn → info (PO awaiting receipt last); max 5. */
function attentionRows(data: DashboardData, worst: AttentionRow | null, gap: TablaGap | null, usedIn?: Record<string, string>): AttentionRow[] {
  const base = data.attention.map((item, index) => attentionRow(item, index, usedIn));
  const gapRow: AttentionRow | null = gap
    ? { key: "gap", severity: "warn", icon: CalendarDays, title: gap.title, hint: gap.text, href: "/raspored", badge: copy.attention.badge.gap }
    : null;
  const awaiting = data.orders?.recent.find((order) => order.status === "poslato");
  const po: AttentionRow | null = awaiting ? {
    key: `po-${awaiting.id}`,
    severity: "info",
    icon: Truck,
    title: copy.attention.poAwaiting(awaiting.number),
    hint: [awaiting.supplierName ?? copy.orders.noSupplier, copy.orders.sent(shortDate(belgradeDateString(new Date(awaiting.sentAt ?? awaiting.createdAt))))].join(" · "),
    href: `/purchase-orders/${awaiting.id}`,
    badge: copy.attention.badge.po,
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
      footer={<><span /><TextLink href="/notifications">{copy.attention.all}</TextLink></>}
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
                  <span className="tb-att-t"><b>{row.title}</b><small>{row.hint}</small></span>
                  <span className={styles.badge} data-sev={row.severity}>{row.badge}</span>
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
    badge: copy.attention.badge.foodCost,
  } : null;
  return <AttentionList rows={attentionRows(data, worst, gap, usedIn)} />;
}

// ---------------------------------------------------------------------------
// Recent recipes table (last updated first)
// ---------------------------------------------------------------------------

function RecentRecipesCard({ data, recipeCosts }: { data: DashboardData; recipeCosts: Promise<DashboardRecipeCosts> }) {
  const r = copy.recent;
  const hasRecipes = data.recipes.length > 0;
  return (
    <Card title={r.title} icon={BookOpen} link={hasRecipes ? { href: "/recipes", label: r.link } : undefined}>
      {hasRecipes ? (
        <Suspense fallback={<CardSkeleton rows={4} />}>
          <RecentRecipesTable data={data} recipeCosts={recipeCosts} />
        </Suspense>
      ) : (
        <CardEmpty
          icon={BookOpen}
          text={r.empty}
          action={<Link href="/recipes" className="tb-btn focus-ring mt-2"><Plus aria-hidden="true" />{copy.actions.newRecipe}</Link>}
        />
      )}
    </Card>
  );
}

function RecentRecipesTable({ data, recipeCosts }: { data: DashboardData; recipeCosts: Promise<DashboardRecipeCosts> }) {
  const { recipes, portionCosts } = use(recipeCosts);
  const netPrice = new Map(recipes.map((recipe) => [recipe.id, recipe.sellingPriceNet]));
  const r = copy.recent;
  return (
    <div className="tb-cd-b overflow-x-auto">
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{r.recipe}</th>
            <th scope="col">{r.portions}</th>
            <th scope="col">{r.foodCost}</th>
            <th scope="col">{r.portionCost}</th>
          </tr>
        </thead>
        <tbody>
          {data.recipes.slice(0, 5).map((recipe, index) => {
            const cost = portionCosts[recipe.id];
            const net = netPrice.get(recipe.id) ?? 0;
            const pct = cost !== undefined && net > 0 ? foodCostPercentFromPrices(cost, net) : null;
            return (
              <tr key={recipe.id}>
                <th scope="row">
                  <span className={styles.recipeCell}>
                    <span className={styles.initial} data-tone={index % 4} aria-hidden="true">{recipe.name.trim().charAt(0).toUpperCase() || "?"}</span>
                    <Link href={`/recipes/${recipe.id}`} className="focus-ring">{recipe.name}</Link>
                  </span>
                </th>
                <td>{r.portionsValue(recipe.portions)}</td>
                <td className={pct !== null && isOverVenueTarget(pct, data.target) ? "tb-warn" : undefined}>
                  <span className={styles.pctCell}>
                    {pct === null ? null : (
                      <svg className={styles.pctBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
                        <rect width="100" height="4" rx="2" className={styles.meterTrack} />
                        <rect width={Math.round(Math.min(100, Math.max(0, pct)))} height="4" rx="2" fill="currentColor" />
                      </svg>
                    )}
                    {pct === null ? "—" : formatPercent(pct)}
                  </span>
                </td>
                <td>{cost === undefined ? "—" : `${formatMoney(cost)} din`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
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

  return (
    <SpotlightGroup className={styles.dashboard}>
      <OfflineCacheSeeder recipes={recipes} ingredients={ingredients} templates={templates} />
      <TablaHero data={data} />
      <div className="grid gap-4 empty:hidden">
        <FirstRunChecklist steps={checklistSteps} onDismiss={() => setSetupDismissed(true)} />
        {loadError ? <RouteError message={sr.listStates.dashboard.error} /> : null}
      </div>

      {/* Until the first steps are done the Tabla shows only them. */}
      {setupMode ? null : <>

      <section className={styles.metrics} aria-label={copy.kpiLabel}>
        <Suspense fallback={<KpiFallback />}>
          <AvgPortionKpi recipeCosts={recipeCosts} />
        </Suspense>
        <Suspense fallback={<KpiFallback />}>
          <FoodCostKpi target={data.target} recipeCosts={recipeCosts} heroSales={heroSales} />
        </Suspense>
        <RecipeCountKpi data={data} />
        <IngredientCountKpi data={data} />
      </section>

      {/* Chart (+ alerts under it when the brief takes the right column). */}
      <div className={styles.main}>
        <div className={styles.col}>
          <ChartCard data={data} recipeCosts={recipeCosts} heroSales={heroSales} />
          {brief ? alerts : null}
        </div>
        <div className={styles.col}>
          {brief ? <DailyBrief data={data} recipeCosts={recipeCosts} heroSales={heroSales} today={today} extras={brief} /> : alerts}
        </div>
      </div>

      <RecentRecipesCard data={data} recipeCosts={recipeCosts} />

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
    </SpotlightGroup>
  );
}
