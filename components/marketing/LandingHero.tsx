import Link from "next/link";
import { ArrowRight, Package, Smartphone } from "lucide-react";
import { sr } from "@/lib/i18n/sr";
import { primaryCtaClass, secondaryCtaClass } from "./landing-links";

const copy = sr.marketing.landing;
const heroAccentAt = copy.heroTitle.search(/\bkoliko\b/);
const heroLead = heroAccentAt > 0 ? copy.heroTitle.slice(0, heroAccentAt) : copy.heroTitle;
const heroAccent = heroAccentAt > 0 ? copy.heroTitle.slice(heroAccentAt) : "";

const exampleRows = [
  { name: "Pileće meso", qty: "400 g", price: "1.350 din/kg", total: "540" },
  { name: "Šargarepa", qty: "200 g", price: "180 din/kg", total: "36" },
  { name: "Rezanci", qty: "100 g", price: "240 din/kg", total: "24" },
] as const;

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12"
    >
      <div className="flex min-w-0 flex-col gap-5">
        <p className="app-eyebrow">{copy.heroLabel}</p>
        <h1
          id="hero-title"
          className="max-w-[11.25em] text-balance text-[clamp(2.125rem,5.2vw,3.75rem)] leading-[1.08] font-semibold tracking-[-0.04em] text-text"
        >
          {heroLead}
          {heroAccent ? <span className="landing-gradient-text">{heroAccent}</span> : null}
        </h1>
        <p className="max-w-lg text-base leading-relaxed text-text-2 sm:text-lg">
          {copy.heroSubtitle}
        </p>
        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
          <Link
            id="landing-hero-cta"
            href="/register"
            prefetch={false}
            data-landing-cta="hero"
            className={`${primaryCtaClass} gap-2`}
          >
            {copy.primaryCta}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link href="#paketi" className={secondaryCtaClass}>
            {copy.plansCta}
          </Link>
        </div>
        <p className="flex items-center gap-2 text-sm text-text-2">
          <Smartphone className="size-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>{copy.deviceLine}</span>
        </p>
      </div>

      <div className="min-w-0">
        <article
          aria-label={copy.exampleAria}
          className="rounded-2xl border border-border-strong bg-surface p-4 shadow-[var(--shadow)] sm:p-5"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-text-3">
                {copy.exampleBadge}
              </p>
              <p className="mt-1 text-base font-semibold tracking-tight text-text sm:text-lg">
                {copy.exampleTitle}
              </p>
            </div>
            <Package className="size-5 shrink-0 text-accent" aria-hidden="true" />
          </div>

          <ul className="divide-y divide-border border-y border-border">
            {exampleRows.map((row) => (
              <li
                key={row.name}
                className="grid grid-cols-[minmax(0,1fr)_4rem] gap-x-3 gap-y-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_4rem_6rem_4rem] sm:items-center"
              >
                <span className="font-medium text-text">{row.name}</span>
                <span className="text-right tabular-nums text-text-2 sm:text-left">
                  {row.qty}
                </span>
                <span className="col-span-2 text-text-3 sm:col-span-1 sm:tabular-nums">
                  {row.price}
                </span>
                <span className="col-start-2 row-start-1 text-right font-semibold tabular-nums text-text sm:col-start-auto sm:row-start-auto">
                  {row.total} din
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-end justify-between gap-3 rounded-xl bg-surface-2 px-3 py-3 sm:px-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.06em] text-text-3">
                {copy.exampleTotalLabel}
              </p>
              <p className="text-sm text-text-2">{copy.exampleMath}</p>
            </div>
            <p className="w-24 shrink-0 text-right text-2xl font-semibold tabular-nums tracking-tight text-text">
              {copy.examplePortion}
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}
