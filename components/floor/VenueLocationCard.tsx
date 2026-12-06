import { MapPin, Navigation } from "lucide-react";
import type { ReactNode } from "react";
import { directionsUrl, osmEmbedUrl, type VenueLocation } from "@/lib/floor/layout";
import { cn } from "@/lib/utils/cn";
import fx from "./reservations.module.css";

/** Tinted, non-interactive map with a dropping pin and a name/address card; "Kako stići" opens real directions. */
export function VenueLocationCard({ name, location, action, className }: { name: string; location: VenueLocation; action?: ReactNode; className?: string }) {
  return (
    <figure className={cn("relative isolate overflow-hidden rounded-3xl", fx.mapFrame, className)}>
      <iframe
        // Remount when the point changes so the embed recentres.
        key={`${location.lat},${location.lng}`}
        title={`Mapa: ${name}, ${location.address}`}
        src={osmEmbedUrl(location)}
        loading="lazy"
        referrerPolicy="no-referrer"
        tabIndex={-1}
        className={cn("pointer-events-none absolute inset-0 size-full border-0", fx.mapTiles)}
      />
      <div className={fx.mapShade} aria-hidden="true" />
      {/* Embed is centred on the venue, so the pin sits in the middle. */}
      <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
        <span className={fx.mapPulse} />
        <span className={fx.mapPin}>
          <MapPin className="size-5" />
        </span>
      </div>
      <figcaption className={cn("absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-3 rounded-2xl p-4 sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-md", fx.mapCard)}>
        <span className="grid min-w-0 gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--map-accent)]">Lokacija</span>
          <span className={cn(fx.serif, "truncate text-xl font-medium text-[var(--warm-cream)]")}>{name}</span>
          <span className="flex items-start gap-1.5 text-sm text-white/75">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {location.address}
          </span>
        </span>
        <span className="flex flex-wrap gap-2">
          <a
            href={directionsUrl(location)}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-[var(--map-accent)] px-4 text-sm font-semibold text-[#06140d] transition hover:brightness-110"
          >
            <Navigation className="size-4" aria-hidden="true" /> Kako stići
            <span className="sr-only">(otvara Google mape u novom prozoru)</span>
          </a>
          {action}
        </span>
      </figcaption>
    </figure>
  );
}
