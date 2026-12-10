"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  ChefHat,
  Package,
  UserPlus,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

const copy = sr.onboarding.guide;
const S = copy.stepper;
const STEP_ICONS: LucideIcon[] = [UserPlus, Wheat, ChefHat, Calculator, Package];

/** Sample screens are illustrative only (fixed demo data, not user data). */
function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-bg" aria-hidden="true">
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="size-2.5 rounded-full bg-border-strong" />
        <span className="ml-3 text-xs font-medium text-muted">{title}</span>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}

const Row = ({ cells, strong }: { cells: string[]; strong?: boolean }) => (
  <div
    className={cn(
      "grid grid-cols-[1fr_auto_auto] gap-4 border-b border-border py-2.5 text-sm last:border-0",
      strong ? "font-semibold text-text" : "text-text-2",
    )}
  >
    <span>{cells[0]}</span>
    <span className="tabular-nums text-muted">{cells[1]}</span>
    <span className="w-20 text-right tabular-nums">{cells[2]}</span>
  </div>
);

const SCREENS: ReactNode[] = [
  <Screen key="nalog" title="foodrino.com/register">
    <div className="mx-auto flex max-w-xs flex-col gap-3 py-2">
      <div className="rounded-lg border border-border px-3 py-2.5 text-sm text-muted">kuhinja@restoran.rs</div>
      <div className="rounded-lg border border-border px-3 py-2.5 text-sm tracking-widest text-muted">••••••••</div>
      <div className="rounded-lg bg-accent px-3 py-2.5 text-center text-sm font-semibold text-text-on-accent">
        Napravi nalog
      </div>
    </div>
  </Screen>,
  <Screen key="sastojci" title="Sastojci">
    <Row cells={["Sastojak", "Jedinica", "Cena"]} strong />
    <Row cells={["Brašno T-400", "kg", "85 RSD"]} />
    <Row cells={["Jaja", "kom", "18 RSD"]} />
    <Row cells={["Mleko 2,8%", "l", "120 RSD"]} />
    <Row cells={["Ulje", "l", "210 RSD"]} />
  </Screen>,
  <Screen key="recept" title="Recept · Palačinke">
    <div className="mb-3 flex gap-2 text-xs">
      <span className="rounded-full bg-[var(--accent-soft-strong)] px-2.5 py-1 font-semibold text-accent">10 porcija</span>
      <span className="rounded-full border border-border px-2.5 py-1 text-muted">Doručak</span>
    </div>
    <Row cells={["Brašno T-400", "1 kg", "85 RSD"]} />
    <Row cells={["Jaja", "10 kom", "180 RSD"]} />
    <Row cells={["Mleko 2,8%", "1,5 l", "180 RSD"]} />
    <Row cells={["Ulje", "0,1 l", "21 RSD"]} />
  </Screen>,
  <Screen key="trosak" title="Recept · Palačinke">
    <p className="text-xs font-semibold uppercase tracking-wider text-muted">Trošak porcije</p>
    <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight text-text">
      46,60 <span className="text-lg text-muted">RSD</span>
    </p>
    <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-border">
      <span className="w-[39%] bg-accent" />
      <span className="w-[39%] bg-warning" />
      <span className="w-[18%] bg-success" />
      <span className="w-[4%] bg-text-3" />
    </div>
    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-text-2">
      <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-accent" />Jaja 18,00</span>
      <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-warning" />Mleko 18,00</span>
      <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-success" />Brašno 8,50</span>
      <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-text-3" />Ulje 2,10</span>
    </div>
  </Screen>,
  <Screen key="zalihe" title="Skladište">
    {[
      ["Brašno T-400", "12 kg", false],
      ["Jaja", "8 kom", true],
      ["Mleko 2,8%", "14 l", false],
      ["Ulje", "1 l", true],
    ].map(([name, qty, low]) => (
      <div key={name as string} className="flex items-center justify-between border-b border-border py-2.5 text-sm last:border-0">
        <span className="text-text-2">{name}</span>
        <span className="flex items-center gap-3">
          <span className="tabular-nums text-muted">{qty}</span>
          {low ? (
            <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-semibold text-warning">
              Naruči
            </span>
          ) : (
            <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-success">OK</span>
          )}
        </span>
      </div>
    ))}
  </Screen>,
];

/**
 * Getting-started steps as a tabbed guide: step list on the left, the chosen
 * step with a sample app screen on the right. Every panel is server-rendered
 * (inactive ones `hidden`), and `#korak-N` in the URL opens that step.
 */
export function StepGuide() {
  const steps = copy.steps;
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const fromHash = () => {
      const n = Number(window.location.hash.match(/^#korak-(\d+)$/)?.[1]);
      if (n >= 1 && n <= steps.length) setActive(n - 1);
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [steps.length]);

  const select = (index: number, focus = false) => {
    const next = (index + steps.length) % steps.length;
    setActive(next);
    if (focus) tabRefs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, number> = {
      ArrowDown: active + 1,
      ArrowRight: active + 1,
      ArrowUp: active - 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: steps.length - 1,
    };
    if (event.key in keys) {
      event.preventDefault();
      select(keys[event.key], true);
    }
  };

  return (
    <div className="grid overflow-hidden rounded-2xl border border-border bg-surface lg:grid-cols-[18rem_1fr]">
      {/* Step list */}
      <div
        role="tablist"
        aria-label={copy.stepsTitle}
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
        className="flex gap-1 overflow-x-auto border-b border-border p-2 lg:flex-col lg:border-b-0 lg:border-r lg:p-3"
      >
        {steps.map((step, index) => {
          const Icon = STEP_ICONS[index] ?? Check;
          const selected = index === active;
          const done = index < active;
          return (
            <button
              key={step.title}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`korak-tab-${index + 1}`}
              aria-selected={selected}
              aria-controls={`korak-${index + 1}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(index)}
              className={cn(
                "focus-ring flex min-h-12 shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors",
                selected
                  ? "bg-[var(--accent-soft-strong)] text-text"
                  : "text-text-2 hover:bg-[var(--accent-soft-faint)] hover:text-text",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums transition-colors",
                  selected && "border-accent bg-accent text-text-on-accent",
                  done && "border-[var(--accent-line)] text-accent",
                  !selected && !done && "border-border-strong text-muted",
                )}
              >
                {done ? <Check className="size-4" aria-hidden="true" /> : selected ? <Icon className="size-4" aria-hidden="true" /> : index + 1}
              </span>
              <span className="whitespace-nowrap lg:whitespace-normal">{step.title}</span>
            </button>
          );
        })}
      </div>

      {/* Panels */}
      {steps.map((step, index) => (
        <div
          key={step.title}
          role="tabpanel"
          id={`korak-${index + 1}`}
          aria-labelledby={`korak-tab-${index + 1}`}
          hidden={index !== active}
          tabIndex={0}
          className="scroll-mt-28 p-6 outline-none sm:p-8 lg:p-10"
        >
          <div className="grid items-center gap-8 xl:grid-cols-[1fr_1.1fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                {S.progress(index + 1, steps.length)}
              </p>
              <h3 className="mt-2 text-balance text-2xl font-semibold leading-tight tracking-tight text-text sm:text-3xl">
                {step.title}
              </h3>
              <ul className="mt-5 flex flex-col gap-3">
                {step.body.map((sentence) => (
                  <li key={sentence} className="flex gap-3 text-base leading-relaxed text-text-2">
                    <Check className="mt-1 size-4 shrink-0 text-accent" aria-hidden="true" />
                    {sentence}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={step.href}
                  prefetch={false}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-text-on-accent transition-opacity hover:opacity-90"
                >
                  {step.linkLabel}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                {index < steps.length - 1 && (
                  <button
                    type="button"
                    onClick={() => select(index + 1, true)}
                    className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-text-2 transition-colors hover:border-[var(--accent-line)] hover:text-text"
                  >
                    {S.next}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                )}
                {index > 0 && (
                  <button
                    type="button"
                    onClick={() => select(index - 1, true)}
                    aria-label={S.prev}
                    className="focus-ring inline-flex size-11 items-center justify-center rounded-full text-muted transition-colors hover:text-text"
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            {SCREENS[index]}
          </div>
        </div>
      ))}
    </div>
  );
}
