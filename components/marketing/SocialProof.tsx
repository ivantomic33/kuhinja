import Image from "next/image";
import {
  landingTestimonials,
  partnerLogos,
  pilotRestaurantCount,
  type LandingTestimonial,
} from "@/content/landing-social-proof";
import { sr } from "@/lib/i18n/sr";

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
      <h2 id="social-proof-title" className="mb-5 text-ui-2xl sm:text-ui-3xl">
        {sr.marketing.landing.socialProof}
      </h2>
      <div className="landing-stagger grid gap-4 sm:grid-cols-2">
        {approved.map(({ quote, attribution }) => (
          <figure key={quote} className="rounded-xl border border-border bg-surface p-6">
            <blockquote>{quote}</blockquote>
            <figcaption className="mt-2 text-sm text-text-2">{attribution}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
