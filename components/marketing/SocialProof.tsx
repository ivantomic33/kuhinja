import Image from "next/image";
import {
  landingTestimonials,
  partnerLogos,
  pilotRestaurantCount,
  type LandingTestimonial,
} from "@/content/landing-social-proof";
import { sr } from "@/lib/i18n/sr";

export function SocialProof({
  testimonials = landingTestimonials,
}: {
  testimonials?: readonly LandingTestimonial[];
}) {
  const approved = testimonials.filter(({ approvedAt, quote, attribution }) =>
    approvedAt?.trim() && quote.trim() && attribution.trim(),
  );
  if (!approved.length && !pilotRestaurantCount && !partnerLogos.length) return null;

  return (
    <section aria-labelledby="social-proof-title">
      <h2 id="social-proof-title" className="mb-5 text-ui-kpi font-semibold tracking-tight">
        {sr.marketing.landing.socialProof}
      </h2>
      {pilotRestaurantCount ? (
        <p className="mb-4 text-text-2">Restorana u pilot fazi: {pilotRestaurantCount}</p>
      ) : null}
      {partnerLogos.length ? (
        <ul aria-label="Partneri" className="mb-4 flex flex-wrap gap-4">
          {partnerLogos.map(({ src, name }) => (
            <li key={src} className="rounded-lg border border-border bg-surface p-3">
              <Image src={src} alt={name} width={140} height={56} className="h-14 w-35 object-contain" loading="lazy" />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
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
