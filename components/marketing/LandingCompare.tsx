"use client";

import { useRef, type ChangeEvent } from "react";
import { GripVertical, SplitSquareHorizontal } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

const copy = sr.marketing.landing.compare;

// Same recipe on both sides; totals match the hero screenshot (200 din).
const rows = [
  { name: "Piletina", qty: "0,25 kg", price: "600,00", cost: "150,00" },
  { name: "Rezanci", qty: "0,08 kg", price: "250,00", cost: "20,00" },
  { name: "Šargarepa", qty: "0,10 kg", price: "80,00", cost: "8,00" },
  { name: "Celer", qty: "0,05 kg", price: "160,00", cost: "8,00" },
  { name: "Začini i ostalo", qty: "1 kom", price: "14,00", cost: "14,00" },
] as const;

const scribbles = [
  { name: "piletina", line: "0,25 × 5?? 0", crossed: "450" },
  { name: "rezanci", line: "80 g … 20?", crossed: "" },
  { name: "šargarepa", line: "100 g × 80", crossed: "60" },
  { name: "celer", line: "?", crossed: "" },
  { name: "začini", line: "oko 10–15", crossed: "" },
] as const;

function BeforePaper() {
  return (
    <div className="compare-paper absolute inset-0 overflow-hidden px-5 pb-5 pt-14 font-mono text-[var(--receipt-ink)] sm:px-8 sm:pb-8">
      <p className="text-sm font-semibold uppercase tracking-[0.14em] opacity-70">Pileća supa / 1 porc.</p>
      <ul className="mt-4 grid gap-2.5 text-sm sm:text-base">
        {scribbles.map(({ name, line, crossed }) => (
          <li key={name} className="flex flex-wrap items-baseline gap-x-3">
            <span className="w-24 shrink-0 sm:w-28">{name}</span>
            {crossed ? <span className="line-through decoration-2 opacity-60">{crossed}</span> : null}
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 border-t-2 border-dashed border-current/40 pt-3 text-base font-semibold sm:text-lg">
        ukupno ≈ <span className="line-through decoration-2 opacity-60">170</span> 190? 210?
      </p>
      <p className="compare-note mt-5 w-fit max-w-[16rem] rotate-[-3deg] px-3 py-2 font-sans text-sm font-semibold">
        Piletina poskupela, preračunati sve recepte!
      </p>
    </div>
  );
}

function AfterApp() {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[linear-gradient(180deg,var(--surface-2),var(--background))] px-5 pb-5 pt-14 sm:px-8 sm:pb-8">
      <div className="ml-auto flex h-full max-w-xl flex-col">
        <div className="flex items-center justify-between gap-3">
          <p className="text-ui-lg font-semibold tracking-tight text-text">Pileća supa</p>
          <span className="rounded-full border border-success/40 bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
            Cene ažurirane
          </span>
        </div>
        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-text-3">
              <th className="py-2 font-medium">Sastojak</th>
              <th className="hidden py-2 font-medium sm:table-cell">Količina</th>
              <th className="py-2 text-right font-medium">din</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, qty, cost }) => (
              <tr key={name} className="border-b border-border/60">
                <td className="py-2 text-text">{name}</td>
                <td className="hidden py-2 text-text-2 tabular-nums sm:table-cell">{qty}</td>
                <td className="py-2 text-right text-text tabular-nums">{cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <span className="text-sm text-text-2">Trošak porcije</span>
          <span className="text-ui-2xl font-semibold tracking-tight text-accent tabular-nums">200,00 din</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Before/after slider (after 21st.dev "Compare"): a handwritten costing on
 * paper under the same recipe in the app. A native range input drives the
 * split, so keyboard and screen readers work; the position is written as a
 * CSS custom property through the CSSOM (no inline style attribute).
 */
export function LandingCompare() {
  const stage = useRef<HTMLDivElement>(null);

  function onInput(event: ChangeEvent<HTMLInputElement>) {
    stage.current?.style.setProperty("--compare-pos", `${event.currentTarget.value}%`);
  }

  return (
    <section aria-labelledby="compare-title" className="flex flex-col items-center text-center">
      <SectionEyebrow icon={SplitSquareHorizontal}>{copy.eyebrow}</SectionEyebrow>
      <h2 id="compare-title" className={`${sectionTitleClass} mt-4`}>{copy.title}</h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-text-2">{copy.body}</p>

      <figure className="mt-10 w-full">
        <div
          ref={stage}
          className="compare-stage fx-card relative h-[26rem] w-full overflow-hidden rounded-xl text-left sm:h-[24rem] lg:h-[26rem]"
        >
          <div aria-hidden="true">
            <BeforePaper />
            <div className="compare-after absolute inset-0">
              <AfterApp />
            </div>
            <span className="compare-tag absolute left-3 top-3 z-10 rounded-full px-2.5 py-1 text-xs font-semibold">{copy.before}</span>
            <span className="compare-tag compare-tag-after absolute right-3 top-3 z-10 rounded-full px-2.5 py-1 text-xs font-semibold">{copy.after}</span>
            <span className="compare-handle absolute inset-y-0 z-20 w-0.5">
              <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-accent/50 bg-background text-accent shadow-[0_0_24px_-4px_color-mix(in_srgb,var(--accent)_70%,transparent)]">
                <GripVertical className="size-4" />
              </span>
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            defaultValue={50}
            onChange={onInput}
            aria-label={copy.slider}
            className="compare-range absolute inset-0 z-30 size-full cursor-ew-resize opacity-0"
          />
        </div>
        <figcaption className="sr-only">{copy.description}</figcaption>
      </figure>
    </section>
  );
}
