import type { CSSProperties } from "react";
import { ChefHat, Clock3, Package } from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import {
  demoFoodCostPct,
  demoFoodCostTrend,
  demoPortionCost,
  demoRecipe,
  demoShifts,
  demoStock,
  formatDemoDin,
  formatDemoPct,
} from "./demo-data";

const toneDot = {
  danger: "bg-[#f87171]",
  warning: "bg-[#fbbf24]",
  ok: "bg-[#4ade80]",
} as const;

type FloatProps = {
  className: string;
  depth: number;
  bob: string;
  delay: number;
  children: React.ReactNode;
};

/** Outer layer: pointer parallax. Middle: slow float. Inner: hover lift. */
function Float({ className, depth, bob, delay, children }: FloatProps) {
  return (
    <div
      className={cn("fr-float-card pointer-events-auto absolute", className)}
      style={{ "--depth": depth } as CSSProperties}
    >
      <div className="fr-enter-card" style={{ "--enter-delay": `${delay}ms` } as CSSProperties}>
        <div className="fr-float-bob" style={{ "--bob": bob, "--bob-delay": `${delay / 1000}s` } as CSSProperties}>
          <div className="fr-glass fr-float-inner rounded-2xl p-3.5 sm:p-4">{children}</div>
        </div>
      </div>
    </div>
  );
}

function CardHead({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-2">
      <span className="grid size-6 place-items-center rounded-md bg-accent/15 text-accent">{icon}</span>
      {label}
    </p>
  );
}

export function HeroCards() {
  const copy = sr.marketing.home.cards;
  const pct = demoFoodCostPct;
  const max = Math.max(...demoFoodCostTrend);
  const min = Math.min(...demoFoodCostTrend) - 1.5;

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {/* Recipe */}
      <Float className="left-[2%] top-[6%] w-[13.5rem] sm:left-[3%] sm:w-[15rem]" depth={1.4} bob="7s" delay={650}>
        <CardHead icon={<ChefHat size={14} />} label={copy.recipeLabel} />
        <p className="mt-2.5 text-[15px] font-semibold leading-tight text-text">{demoRecipe.name}</p>
        <p className="mt-0.5 text-xs text-text-2">{copy.ingredients(demoRecipe.ingredients.length)}</p>
        <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/5">
          {demoRecipe.ingredients.map((item, index) => (
            <span
              key={item.name}
              className="h-full"
              style={{
                width: `${(item.cost / demoPortionCost) * 100}%`,
                background: `rgba(255, ${117 + index * 28}, ${24 + index * 30}, ${1 - index * 0.14})`,
              }}
            />
          ))}
        </div>
        <p className="mt-3 flex items-baseline gap-1.5">
          <span className="text-xl font-semibold tabular-nums text-text">{formatDemoDin(demoPortionCost)}</span>
          <span className="text-xs text-text-2">din {copy.perPortion}</span>
        </p>
      </Float>

      {/* Food cost: ring + weekly trend */}
      <Float className="bottom-[4%] right-[2%] w-[14rem] sm:bottom-auto sm:right-[1%] sm:top-[30%] sm:w-[16rem]" depth={2} bob="8s" delay={850}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-text-2">{copy.foodCostLabel}</p>
        <div className="mt-3 flex items-center gap-3">
          <div className="relative size-16 shrink-0">
            <svg viewBox="0 0 36 36" className="fr-ring size-16">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3.5" />
              <circle
                className="fr-ring-value"
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                stroke="url(#fr-ring-grad)"
                strokeWidth="3.5"
                strokeLinecap="round"
                pathLength={100}
                strokeDashoffset={100 - pct}
              />
              <defs>
                <linearGradient id="fr-ring-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ff963d" />
                  <stop offset="100%" stopColor="#ff7518" />
                </linearGradient>
              </defs>
            </svg>
            <span className="absolute inset-0 grid place-items-center text-[13px] font-semibold tabular-nums text-text">
              {formatDemoPct(pct).replace("%", "")}
              <span className="sr-only">%</span>
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-text">{copy.target}</p>
            <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#4ade80]/10 px-2 py-0.5 text-[11px] font-semibold text-[#86efac]">
              <span className="size-1.5 rounded-full bg-[#4ade80]" />
              {copy.inTarget}
            </p>
          </div>
        </div>
        <div className="mt-3 flex h-12 items-end gap-1.5">
          {demoFoodCostTrend.map((value, index) => (
            <span
              key={index}
              className={cn(
                "flex-1 rounded-t-[3px]",
                index === demoFoodCostTrend.length - 1 ? "bg-gradient-to-t from-accent to-accent-hover" : "bg-white/10",
              )}
              style={{ height: `${((value - min) / (max - min)) * 100}%` }}
            />
          ))}
        </div>
      </Float>

      {/* Inventory */}
      <Float className="bottom-[5%] left-[6%] hidden w-[13rem] sm:block" depth={1.1} bob="9s" delay={1050}>
        <CardHead icon={<Package size={14} />} label={copy.stockLabel} />
        <ul className="mt-2.5 space-y-1.5">
          {demoStock.map((item) => (
            <li key={item.name} className="flex items-center justify-between gap-3 text-[13px]">
              <span className="text-text">{item.name}</span>
              <span className="inline-flex items-center gap-1.5 text-xs text-text-2">
                <span className={cn("size-1.5 rounded-full", toneDot[item.tone])} />
                {item.status}
              </span>
            </li>
          ))}
        </ul>
      </Float>

      {/* Shift */}
      <Float className="right-[8%] top-[2%] hidden w-[12.5rem] lg:block" depth={0.8} bob="10s" delay={1250}>
        <CardHead icon={<Clock3 size={14} />} label={copy.shiftLabel} />
        <ul className="mt-2.5 space-y-1.5">
          {demoShifts.map((shift) => (
            <li key={shift.name} className="flex items-center justify-between gap-2 text-[13px]">
              <span className="flex items-center gap-2 text-text">
                <span className="grid size-5 place-items-center rounded-full bg-white/10 text-[10px] font-semibold">
                  {shift.name[0]}
                </span>
                {shift.name}
              </span>
              <span className="text-xs tabular-nums text-text-2">{shift.time}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-text-2">
          {demoShifts.length} {copy.onShift}
        </p>
      </Float>
    </div>
  );
}
