import {
  BarChart3,
  BookOpenText,
  Calculator,
  CalendarClock,
  Carrot,
  ClipboardCheck,
  ClipboardList,
  FileUp,
  PackageOpen,
  Star,
  Thermometer,
  Trash2,
  Truck,
  Users,
  Warehouse,
  WheatOff,
  type LucideIcon,
} from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { demoPortionCost, demoRecipe, formatDemoDin } from "./demo-data";
import { SectionHeading } from "./SectionHeading";

type ModuleKey = keyof typeof sr.marketing.home.modules;
type Size = "xl" | "wide" | "sm";

const LAYOUT: { key: ModuleKey; icon: LucideIcon; size: Size }[] = [
  { key: "kalkulacije", icon: Calculator, size: "xl" },
  { key: "recepti", icon: BookOpenText, size: "wide" },
  { key: "skladiste", icon: Warehouse, size: "wide" },
  { key: "sastojci", icon: Carrot, size: "sm" },
  { key: "normativi", icon: ClipboardList, size: "sm" },
  { key: "alergeni", icon: WheatOff, size: "sm" },
  { key: "popis", icon: ClipboardCheck, size: "sm" },
  { key: "smene", icon: CalendarClock, size: "wide" },
  { key: "haccp", icon: Thermometer, size: "wide" },
  { key: "otpad", icon: Trash2, size: "sm" },
  { key: "trebovanje", icon: PackageOpen, size: "sm" },
  { key: "izvestaji", icon: BarChart3, size: "wide" },
  { key: "narudzbine", icon: Truck, size: "sm" },
  { key: "zaposleni", icon: Users, size: "sm" },
  { key: "recenzije", icon: Star, size: "sm" },
  { key: "uvoz", icon: FileUp, size: "sm" },
];

const sizeClass: Record<Size, string> = {
  xl: "md:col-span-2 lg:row-span-2",
  wide: "md:col-span-2",
  sm: "",
};

/** Decorative previews for the larger tiles (aria-hidden; sample figures). */
function Visual({ moduleKey }: { moduleKey: ModuleKey }) {
  switch (moduleKey) {
    case "kalkulacije":
      return (
        <div className="mt-6 rounded-xl border border-border bg-black/25 p-4">
          <ul className="space-y-2 text-sm">
            {demoRecipe.ingredients.slice(0, 4).map((item) => (
              <li key={item.name} className="flex items-center justify-between gap-3">
                <span className="truncate text-text-2">{item.name}</span>
                <span className="tabular-nums text-text">{formatDemoDin(item.cost)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <span className="text-sm font-semibold text-text">{sr.marketing.home.costTable.portionCost}</span>
            <span className="text-lg font-semibold tabular-nums text-accent">{formatDemoDin(demoPortionCost)} din</span>
          </div>
          <p className="mt-2 text-[11px] text-text-2">{sr.marketing.home.demoBadge}</p>
        </div>
      );
    case "recepti":
      return (
        <div className="mt-4 flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full border border-border px-3 py-1 text-text-2">× 4</span>
          <span className="h-px flex-1 bg-gradient-to-r from-border to-accent/60" />
          <span className="rounded-full bg-accent/15 px-3 py-1 text-accent">× 40</span>
        </div>
      );
    case "skladiste":
      return (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["bg-[#f87171]", "20%"],
            ["bg-[#fbbf24]", "45%"],
            ["bg-[#4ade80]", "85%"],
          ].map(([color, width]) => (
            <span key={color} className="h-1.5 overflow-hidden rounded-full bg-white/8">
              <span className={cn("block h-full rounded-full", color)} style={{ width }} />
            </span>
          ))}
        </div>
      );
    case "smene":
      return (
        <div className="mt-4 grid grid-cols-7 gap-1">
          {Array.from({ length: 14 }, (_, i) => (
            <span
              key={i}
              className={cn("h-2.5 rounded-sm", [0, 2, 3, 8, 9, 11].includes(i) ? "bg-accent/70" : "bg-white/8")}
            />
          ))}
        </div>
      );
    case "haccp":
      return (
        <svg viewBox="0 0 200 32" className="mt-4 h-8 w-full" preserveAspectRatio="none">
          <path d="M0 22 L25 20 L50 23 L75 19 L100 21 L125 18 L150 20 L175 17 L200 19" fill="none" stroke="#ff7518" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          <line x1="0" x2="200" y1="8" y2="8" stroke="rgba(255,255,255,0.2)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    case "izvestaji":
      return (
        <div className="mt-4 flex h-8 items-end gap-1.5">
          {[40, 65, 50, 80, 60, 90, 72].map((h, i) => (
            <span key={i} className={cn("flex-1 rounded-t-sm", i === 5 ? "bg-accent" : "bg-white/12")} style={{ height: `${h}%` }} />
          ))}
        </div>
      );
    default:
      return null;
  }
}

export function Ecosystem() {
  const copy = sr.marketing.home;
  return (
    <section id="funkcije" aria-labelledby="ecosystem-title" className="scroll-mt-24">
      <SectionHeading id="ecosystem-title" eyebrow={copy.ecosystemEyebrow} title={copy.ecosystemTitle} subtitle={copy.ecosystemSubtitle} />
      <ul className="landing-stagger mt-12 grid gap-3 md:grid-cols-2 lg:grid-flow-dense lg:grid-cols-4 lg:gap-4">
        {LAYOUT.map(({ key, icon: Icon, size }) => {
          const item = copy.modules[key];
          return (
            <li
              key={key}
              data-spotlight
              data-tilt
              className={cn("fr-card flex flex-col p-5", size === "xl" && "lg:p-7", sizeClass[size])}
            >
              <span className={cn("fr-icon", size === "xl" && "size-12")}>
                <Icon size={size === "xl" ? 22 : 18} aria-hidden="true" />
              </span>
              <h3 className={cn("mt-4 font-semibold text-text", size === "xl" ? "text-xl" : "text-base")}>{item.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-text-2">{item.body}</p>
              {size === "sm" ? null : (
                <div aria-hidden="true" className="mt-auto">
                  <Visual moduleKey={key} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
