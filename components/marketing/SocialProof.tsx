import Image from "next/image";
import { MessageSquareQuote } from "lucide-react";
import {
  landingTestimonials,
  partnerLogos,
  pilotRestaurantCount,
  type LandingTestimonial,
} from "@/content/landing-social-proof";
import { sr } from "@/lib/i18n/sr";
import { SectionEyebrow, sectionTitleClass } from "./SectionEyebrow";

export function TrustBar() {
  if (!pilotRestaurantCount && !partnerLogos.length) return null;
  return (
    <div aria-label="Pilot restorani" className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface p-4">
      {pilotRestaurantCount ? <p className="font-semibold">Restorana u pilot fazi: {pilotRestaurantCount}</p> : null}
      {partnerLogos.map(({ src, name }) => (
        <Image key={src} src={src} alt={name} width={140} height={56} className="h-10 w-28 object-contain" loading="lazy" />
      ))}
    </div>
  );
}

const receiptCopy = sr.marketing.landing.receipt;
const approvedDate = new Intl.DateTimeFormat("sr-Latn", { day: "2-digit", month: "2-digit", year: "numeric" });

function formatApproved(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : approvedDate.format(date);
}

/** Decorative barcode: bar widths derived from the quote so each receipt differs. */
function barcode(seed: string) {
  return Array.from({ length: 28 }, (_, i) => ((seed.charCodeAt(i % seed.length) + i) % 3) + 1);
}

/**
 * Approved testimonials printed as kitchen receipts: each one feeds out of a
 * printer slot when the section scrolls into view. Renders nothing until a
 * quote has an approval date — never ship placeholder testimonials.
 */
export function SocialProof({
  testimonials = landingTestimonials,
}: {
  testimonials?: readonly LandingTestimonial[];
}) {
  const approved = testimonials.filter(({ approvedAt, quote, attribution }) =>
    approvedAt?.trim() && quote.trim() && attribution.trim(),
  );
  if (!approved.length) return null;

  return (
    <section aria-labelledby="social-proof-title">
      <SectionEyebrow icon={MessageSquareQuote}>Sa pulta</SectionEyebrow>
      <h2 id="social-proof-title" className={`${sectionTitleClass} mb-8 mt-4`}>
        {sr.marketing.landing.socialProof}
      </h2>
      <div className="relative">
        {/* Printer slot the receipts feed out of. */}
        <div aria-hidden="true" className="receipt-printer relative z-10 flex h-5 items-center justify-between rounded-full px-5">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-text-3">
            {receiptCopy.printer}
          </span>
          <span className="landing-ping size-1.5 rounded-full bg-accent" />
        </div>
        <ul className="landing-stagger grid items-start gap-5 px-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {approved.map(({ quote, attribution, approvedAt }, index) => {
            const number = String(index + 1).padStart(2, "0");
            return (
              <li key={quote} className="receipt-slot -mt-2 overflow-hidden pt-2">
                <figure className="receipt-paper landing-ticket relative bg-[var(--receipt-paper)] px-5 pb-8 pt-5 font-mono text-[var(--receipt-ink)]">
                  <p className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] opacity-70">
                    <span>TreuPlate</span>
                    <span className="tabular-nums">{receiptCopy.header(number)}</span>
                  </p>
                  <blockquote className="receipt-rule mt-4 pt-4 font-sans text-base leading-relaxed">
                    <p>„{quote}“</p>
                  </blockquote>
                  <figcaption className="receipt-rule mt-5 grid gap-1 pt-4 text-xs">
                    <span className="flex justify-between gap-3">
                      <span className="uppercase tracking-[0.12em] opacity-60">{receiptCopy.guest}</span>
                      <span className="text-right font-semibold">{attribution}</span>
                    </span>
                    <span className="flex justify-between gap-3">
                      <span className="uppercase tracking-[0.12em] opacity-60">{receiptCopy.approved}</span>
                      <span className="tabular-nums">{formatApproved(approvedAt!)}</span>
                    </span>
                  </figcaption>
                  <div aria-hidden="true" className="receipt-rule mt-5 pt-4 text-center">
                    <span className="flex h-8 items-stretch justify-center gap-[2px]">
                      {barcode(quote).map((w, i) => (
                        <span key={i} className="bg-current opacity-80" style={{ width: w }} />
                      ))}
                    </span>
                    <span className="mt-2 block text-[10px] uppercase tracking-[0.2em] opacity-60">{receiptCopy.thanks}</span>
                  </div>
                </figure>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
