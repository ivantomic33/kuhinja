import type { Metadata } from "next";
import { Caveat } from "next/font/google";
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import {
  primaryCtaClass,
  secondaryCtaClass,
  textLinkClass,
  trialHref,
} from "@/components/marketing/landing-links";
import { StepGuide } from "@/components/marketing/StepGuide";
import { StepPrism } from "@/components/marketing/StepPrism";
import "@/components/marketing/landing-fx.css";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema, LANDING_FAQ_ITEMS } from "@/content/faq";
import { publicPageMetadata } from "@/lib/seo/metadata";
import * as sr from "@/lib/i18n/sr";

// Hydration scripts need the request's CSP nonce, which only dynamic renders get.
export const dynamic = "force-dynamic";

const copy = sr.onboarding.guide;
const chalk = Caveat({ subsets: ["latin", "latin-ext"], variable: "--font-chalk", display: "swap" });

export const metadata: Metadata = publicPageMetadata(
  copy.metaTitle,
  copy.description,
  "/kako-poceti",
  ["vodič za Foodrino", "unos sastojaka", "obračun troška recepta", "priprema smene"],
);

const eyebrowClass =
  "inline-flex items-center gap-2 rounded-full border border-[var(--accent-line)] bg-[var(--accent-soft-faint)] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent";
const sectionTitle =
  "text-balance text-[clamp(1.5rem,2.6vw,2rem)] font-semibold leading-tight tracking-tight text-text";

export default function KakoPocetiPage() {
  return (
    <>
      <JsonLd data={faqPageSchema(LANDING_FAQ_ITEMS)} />
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-16 pb-16 pt-10 lg:gap-20 lg:pt-16">
        {/* HERO */}
        <section aria-labelledby="kako-poceti-title" className="max-w-2xl">
          <p className={eyebrowClass}>
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            {copy.eyebrow}
          </p>
          <h1
            id="kako-poceti-title"
            className="mt-5 text-balance text-[clamp(2.25rem,5vw,3.5rem)] font-semibold leading-[1.05] tracking-tight text-text"
          >
            {copy.title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-text-2 sm:text-lg">{copy.intro}</p>
          <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">
            <Link href={trialHref} prefetch={false} className={`${primaryCtaClass} gap-2`}>
              {copy.primaryCta}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href="/premium" className={secondaryCtaClass}>
              {copy.secondaryCta}
            </Link>
          </div>
        </section>

        {/* STEPS — one compact numbered grid */}
        <section aria-labelledby="steps-title">
          <h2 id="steps-title" className={`${sectionTitle} mb-8`}>
            {copy.stepsTitle}
          </h2>
          <StepPrism />
          <StepGuide />
        </section>

        {/* GLOSSARY — chalkboard in a wooden frame */}
        <section aria-labelledby="glossary-title" className={`${chalk.variable} fx-chalk-frame rounded-2xl p-2.5 sm:p-3`}>
          <div className="fx-chalk-board relative grid gap-8 overflow-hidden rounded-xl px-6 pb-12 pt-8 sm:px-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
            <div>
              <p className="fx-chalk-hand -rotate-3 text-xl text-[var(--chalk-yellow)]">{copy.glossaryEyebrow}</p>
              <h2 id="glossary-title" className="fx-chalk-hand fx-chalk-write mt-1 text-5xl text-[var(--chalk)]">
                {copy.glossaryTitle}
              </h2>
              <svg className="fx-chalk-underline mt-1 h-3 w-48" viewBox="0 0 200 12" aria-hidden="true">
                <path d="M2 8 C40 2 70 11 105 6 S170 3 198 7" pathLength={1} />
              </svg>
            </div>
            <dl className="grid gap-x-10 sm:grid-cols-2">
              {copy.glossary.map((entry) => (
                <div key={entry.term} className="fx-chalk-rule py-4">
                  <dt className="fx-chalk-hand fx-chalk-write text-2xl text-[var(--chalk-yellow)]">{entry.term}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-[var(--chalk-dim)]">{entry.definition}</dd>
                </div>
              ))}
            </dl>
            <span className="fx-chalk-piece" aria-hidden="true" />
          </div>
        </section>

        {/* FAQ — sticky heading + accordion */}
        <section
          aria-labelledby="faq-title"
          className="grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16"
        >
          <div className="lg:sticky lg:top-24 lg:self-start">
            <h2 id="faq-title" className={sectionTitle}>
              {copy.faqTitle}
            </h2>
            <p className="mt-4 text-sm text-text-2">
              {copy.faqMore}{" "}
              <Link href="/faq" className={textLinkClass}>
                {copy.faqLink}
              </Link>
              .
            </p>
          </div>
          <div className="flex flex-col border-t border-border">
            {LANDING_FAQ_ITEMS.map(({ id, question, answer }) => (
              <details key={id} className="group border-b border-border">
                <summary className="focus-ring flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4 text-base font-semibold text-text transition-colors hover:text-accent [&::-webkit-details-marker]:hidden">
                  {question}
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-text-2 transition-transform group-open:rotate-45 group-open:border-[var(--accent-line)] group-open:text-accent">
                    <Plus className="size-4" aria-hidden="true" />
                  </span>
                </summary>
                <p className="max-w-2xl pb-5 pr-12 text-sm leading-relaxed text-muted">
                  {answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* CLOSING CTA */}
        <section
          aria-labelledby="kako-poceti-cta"
          className="relative overflow-hidden rounded-2xl border border-[var(--accent-line)] bg-surface px-6 py-12 text-center sm:px-12"
        >
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,var(--accent-soft-strong),transparent_65%)]"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-xl">
            <h2 id="kako-poceti-cta" className={sectionTitle}>
              {copy.stepper.done}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-text-2 sm:text-base">{copy.intro}</p>
            <div className="mt-7 flex flex-col justify-center gap-3 min-[420px]:flex-row">
              <Link href={trialHref} prefetch={false} className={`${primaryCtaClass} gap-2`}>
                {copy.primaryCta}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <Link href="/premium" className={secondaryCtaClass}>
                {copy.secondaryCta}
              </Link>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
