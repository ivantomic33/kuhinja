import { MapPin, Navigation, Utensils } from "lucide-react";
import type { ReactNode } from "react";
import {
  directionsUrl,
  osmEmbedUrl,
  type VenueLocation,
} from "@/lib/floor/layout";
import { cn } from "@/lib/utils/cn";
import fx from "./reservations.module.css";

const SEGMENTS = [fx.s1, fx.s2, fx.s3, fx.s4];

/** Dark, non-interactive map with a lime route drawn into the venue pin and a floating card; "Kako stići" opens real directions.
 *  `className` sizes the map box (e.g. aspect ratio); the card sits below it on narrow widths. */
export function VenueLocationCard({
  name,
  location,
  action,
  className,
}: {
  name: string;
  location: VenueLocation;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <figure className={fx.mapFrame}>
      <div className={cn(fx.mapView, className)}>
        <iframe
          // Remount when the point changes so the embed recentres.
          key={`${location.lat},${location.lng}`}
          title={`Mapa: ${name}, ${location.address}`}
          src={osmEmbedUrl(location)}
          loading="lazy"
          referrerPolicy="no-referrer"
          tabIndex={-1}
          className={cn(
            "pointer-events-none absolute inset-0 size-full border-0",
            fx.mapTiles,
          )}
        />
        <div className={fx.mapShade} aria-hidden="true" />
        {/* Decorative route, not real directions; the venue pin is the embed's centre. */}
        <div className={fx.route} aria-hidden="true">
          {SEGMENTS.map((s, i) => (
            <span key={`t${i}`} className={cn(fx.trail, s)} />
          ))}
          {SEGMENTS.map((s, i) => (
            <span key={`s${i}`} className={cn(fx.seg, s)} />
          ))}
          <span className={fx.origin} />
          <span className={fx.mover} />
          <span className={fx.venuePulse} />
          <span className={fx.venuePin}>
            <Utensils className="size-4" />
          </span>
          <span className={fx.venueTag}>{name}</span>
        </div>
        <span className={fx.mapAttrib}>© OpenStreetMap</span>
      </div>
      <figcaption className={fx.mapCard}>
        <span className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-black/45">
          Lokacija
          <span className="font-mono text-[11px] normal-case tracking-normal">
            {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
          </span>
        </span>
        <span className="mt-2 block truncate text-2xl font-bold tracking-tight">
          {name}
        </span>
        <span className="mt-1 flex items-start gap-1.5 text-sm text-black/60">
          <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{" "}
          {location.address}
        </span>
        <span className="my-4 block h-px bg-black/10" aria-hidden="true" />
        <span className="flex flex-wrap gap-2">
          <a
            href={directionsUrl(location)}
            target="_blank"
            rel="noopener noreferrer"
            className="focus-ring inline-flex h-10 items-center gap-2 rounded-full bg-[#121417] px-4 text-sm font-semibold text-white transition hover:bg-black"
          >
            <Navigation
              className="size-4 text-[var(--lime)]"
              aria-hidden="true"
            />{" "}
            Kako stići
            <span className="sr-only">
              (otvara Google mape u novom prozoru)
            </span>
          </a>
          {action}
        </span>
      </figcaption>
    </figure>
  );
}
