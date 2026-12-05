import type { Metadata } from "next";
import { PublicReservations, type PublicVenue, type VenueListItem } from "@/components/floor/PublicReservations";
import { toFloorRoom, toMenu, type FloorTable, type TableStatus } from "@/lib/floor/layout";
import { publicPageMetadata } from "@/lib/seo/metadata";
import { createClient } from "@/lib/supabase/server";

// Statuses change with every reservation; hydration also needs the request's CSP nonce.
export const dynamic = "force-dynamic";

export const metadata: Metadata = publicPageMetadata(
  "Rezervacije",
  "Izaberi lokal, pogledaj meni i ocenu i rezerviši slobodan sto u 3D prikazu sale.",
  "/rezervacije",
  ["rezervacija stola", "restorani", "meni"],
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RezervacijePage({ searchParams }: { searchParams: Promise<{ lokal?: string }> }) {
  const lokal = (await searchParams).lokal;
  const supabase = await createClient();
  // Public RPCs are not in the generated types yet; they expose only occupancy, never guest data.
  const db = supabase as unknown as {
    rpc: (fn: string, args?: object) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
  };

  const [venues, venue] = await Promise.all([
    db.rpc("public_reservation_venues"),
    lokal && UUID.test(lokal) ? db.rpc("public_reservation_venue", { p_workspace_id: lokal }) : Promise.resolve({ data: null, error: null }),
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
        rating: Number(raw.rating) || 0,
        ratingCount: Number(raw.rating_count) || 0,
        tables: raw.tables ?? [],
      }
    : null;

  return (
    <main className="page-gutter mx-auto flex w-full max-w-app flex-col gap-6 pb-16 pt-10">
      <header>
        <h1 className="text-balance text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-tight text-text">Rezervacije</h1>
        <p className="text-text-2">Izaberi lokal, pogledaj meni i rezerviši slobodan sto.</p>
      </header>
      <PublicReservations venues={list} venue={selected} />
    </main>
  );
}
