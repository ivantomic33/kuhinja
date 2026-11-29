import { sr } from "@/lib/i18n/sr";

const copy = sr.marketing.landing;

const shots = [
  {
    title: copy.steps[0]?.title ?? "Sastojci",
    alt: copy.steps[0]?.alt ?? "Ekran sastojaka",
    src: "/landing/ingredients.webp",
  },
  {
    title: copy.steps[1]?.title ?? "Recepti",
    alt: copy.previewAlt,
    src: "/landing/recipe.webp",
  },
  {
    title: copy.steps[2]?.title ?? "Priprema smene",
    alt: copy.steps[2]?.alt ?? "Ekran pripreme smene",
    src: "/landing/shift.webp",
  },
] as const;

export function LandingShowcase() {
  return (
    <section aria-labelledby="showcase-title">
      <h2
        id="showcase-title"
        className="mb-6 text-balance text-ui-kpi font-semibold tracking-tight text-text"
      >
        Kako izgleda u praksi
      </h2>
      <div className="grid gap-6 lg:grid-cols-3">
        {shots.map((shot) => (
          <figure
            key={shot.src}
            className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow)]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={shot.src}
              alt={shot.alt}
              className="aspect-[4/3] w-full object-cover object-top"
              loading="lazy"
            />
            <figcaption className="border-t border-border px-4 py-3 text-sm font-medium text-text">
              {shot.title}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
