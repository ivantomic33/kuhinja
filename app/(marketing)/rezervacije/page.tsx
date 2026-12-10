import type { Metadata } from "next";
import { Fraunces } from "next/font/google";
import fx from "@/components/floor/reservations.module.css";
import { PublicReservations, type PublicVenue, type VenueListItem } from "@/components/floor/PublicReservations";
import { RESERVATION_GUESTS_MAX, nextSlot, toFloorRoom, toLocation, toMenu, type FloorTable, type TableStatus } from "@/lib/floor/layout";
import { navRoute } from "@/components/layout/nav-routes";
import { publicPageMetadata } from "@/lib/seo/metadata";
import { createClient } from "@/lib/supabase/server";

// Statuses change with every reservation; hydration also needs the request's CSP nonce.
export const dynamic = "force-dynamic";

// Serif headings give the page a menu-card feel; loaded only on this route.
const serif = Fraunces({ subsets: ["latin", "latin-ext"], variable: "--font-serif", display: "swap" });

export const metadata: Metadata = {
  ...publicPageMetadata(
    "Rezervacije",
    "Izaberi lokal, pogledaj gde se nalazi, meni i ocenu i rezerviši slobodan sto u 3D prikazu sale.",
    "/rezervacije",
    ["rezervacija stola", "restorani", "meni"],
  ),
  // Until launch the page is only an "uskoro" notice; keep that thin page out of the index.
  ...(navRoute("stolovi").soon ? { robots: { index: false, follow: true } } : {}),
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RezervacijePage({ searchParams }: { searchParams: Promise<{ lokal?: string; termin?: string; gosti?: string }> }) {
  // Not launched yet: guests see the same "uskoro" notice as the app.
  if (navRoute("stolovi").soon) {
    return (
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-6 pb-16 pt-10">
        <h1 className="text-balance text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-tight text-text">Rezervacije</h1>
        <p role="status" className="tb-cd p-6 text-text-2">Rezervacije stižu uskoro.</p>
      </main>
    );
  }
  const { lokal, termin, gosti } = await searchParams;
  // Statuses are for the guest's chosen slot; default is the next half hour, 2 guests.
  const at = termin && !Number.isNaN(Date.parse(termin)) ? new Date(termin).toISOString() : nextSlot();
  const guests = Math.min(RESERVATION_GUESTS_MAX, Math.max(1, Number.parseInt(gosti ?? "", 10) || 2));
  const supabase = await createClient();
  // Public RPCs are not in the generated types yet; they expose only occupancy, never guest data.
  const db = supabase as unknown as {
    rpc: (fn: string, args?: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };

  const [venues, venue] = await Promise.all([
    db.rpc("public_reservation_venues"),
    lokal && UUID.test(lokal) ? db.rpc("public_reservation_venue", { p_workspace_id: lokal, p_at: at }) : Promise.resolve({ data: null, error: null }),
  ]);
  const failed = venues.error ?? venue.error;
  if (failed) {
    // PGRST202 = the reservation migration is not applied yet; anything else is a real outage.
    console.error("[reservations:public]", failed.code, failed.message);
    return (
      <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-6 pb-16 pt-10">
        <h1 className="text-balance text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-tight text-text">Rezervacije</h1>
        <p role="status" className="tb-cd p-6 text-text-2">Rezervacije trenutno nisu dostupne. Pokušaj ponovo malo kasnije.</p>
      </main>
    );
  }

  const list = ((venues.data ?? []) as VenueListItem[]).map((v) => ({ ...v, rating: Number(v.rating) }));
  const raw = venue.data as {
    id: string;
    name: string;
    width?: unknown;
    height?: unknown;
    items?: unknown;
    menu?: unknown;
    location?: unknown;
    rating?: unknown;
    rating_count?: unknown;
    tables?: (FloorTable & { id: string; status: TableStatus })[];
  } | null;
  const selected: PublicVenue | null = raw
    ? {
        id: raw.id,
        name: raw.name,
        room: toFloorRoom(raw),
        menu: toMenu(raw.menu),
        location: toLocation(raw.location),
        rating: Number(raw.rating) || 0,
        ratingCount: Number(raw.rating_count) || 0,
        tables: raw.tables ?? [],
      }
    : null;

  return (
    <main className={`${fx.page} ${serif.variable} page-gutter relative isolate mx-auto flex w-full max-w-app flex-col gap-10 pb-20 pt-12`}>
      <div className={fx.backdrop} aria-hidden="true" />
      <header className="grid max-w-3xl gap-3">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--warm-amber)]">Rezervacije</p>
        <h1 className={`${fx.serif} text-balance text-[clamp(2.25rem,5vw,3.75rem)] font-medium leading-[1.05] text-text`}>
          Pronađi sto u <span className={fx.accentText}>omiljenom lokalu</span>
        </h1>
        <p className="max-w-2xl text-pretty text-base text-text-2 sm:text-lg">Izaberi lokal, termin i broj gostiju, pa klikni na zeleni sto u 3D prikazu sale. Lokal ti potvrđuje rezervaciju emailom.</p>
      </header>
      <PublicReservations venues={list} venue={selected} at={at} guests={guests} />
    </main>
  );
}
