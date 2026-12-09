import type { Metadata } from "next";
import { FloorHero, FloorPlanEditor, FloorShell } from "@/components/floor/FloorPlanEditor";
import { ReservationsPanel, type OwnerReservation, type OwnerTable } from "@/components/floor/ReservationsPanel";
import { navRoute } from "@/components/layout/nav-routes";
import { StoloviTabs } from "@/components/floor/StoloviTabs";
import { VenueLocationEditor } from "@/components/floor/VenueLocationEditor";
import { VenueMenuEditor } from "@/components/floor/VenueMenuEditor";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { ROLE_RANK } from "@/lib/auth/permissions";
import { STOLOVI_TABS, type StoloviTab } from "@/lib/floor/tabs";
import { toFloorRoom, toFloorTable, toLocation, toMenu, type FloorTableRow } from "@/lib/floor/layout";
import { minPlanFor } from "@/lib/plan/entitlements";
import { getSeoSiteUrl } from "@/lib/seo/site";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Rezervacije" };

export default async function StoloviPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  // shortcut: reservations are not launched yet; delete this block (and `soon` in nav-routes) to open them.
  if (navRoute("stolovi").soon) {
    return (
      <FloorShell>
        <FloorHero />
        <p role="status" className="tb-cd p-6 text-text-2">Rezervacije stižu uskoro.</p>
      </FloorShell>
    );
  }
  const requested = (await searchParams).tab;
  const tab: StoloviTab = STOLOVI_TABS.find((t) => t.value === requested)?.value ?? "raspored";
  const workspace = await requirePageRole("chef");
  if (!workspace) {
    return (
      <FloorShell>
        <FloorHero />
        <p className="text-sm text-text-2">Nema aktivnog radnog prostora.</p>
      </FloorShell>
    );
  }

  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc("workspace_has_feature", {
    p_workspace_id: workspace.workspaceId,
    p_feature: "tableReservations",
  });
  if (allowed !== true) {
    return (
      <FloorShell>
        <FloorHero />
        <LockPanel
          title="Raspored sale i rezervacije stolova"
          text="Nacrtaj svoj lokal, rasporedi stolove i stolice, a gosti uskoro rezervišu slobodan sto preko tvog linka."
          bullets={["Veličina lokala, zidovi, vrata, šank i kuhinja", "Okrugli, kvadratni i pravougaoni stolovi sa stolicama", "3D i 2D prikaz sale"]}
          unlockPlan={minPlanFor("tableReservations") ?? "pro"}
          preview={<LockGhostTable columns={["Sto", "Oblik", "Mesta", "Zona"]} />}
        />
      </FloorShell>
    );
  }

  // floor_tables / floor_plans / venue_menus / venue_locations / table_reservations nisu u generisanim tipovima — RLS važi i ovde.
  const db = supabase as unknown as {
    from: (table: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const canEdit = ROLE_RANK[workspace.role] >= ROLE_RANK.manager;
  const fail = (ctx: string, e: { code?: string; message?: string }) => new Error(`[${ctx}] ${e.code ?? ""} ${e.message ?? ""}`);

  let body;
  if (tab === "meni") {
    const { data, error } = await db.from("venue_menus").select("items").eq("workspace_id", workspace.workspaceId).maybeSingle();
    if (error) throw fail("floor-menu", error);
    body = <VenueMenuEditor initialItems={toMenu(data?.items)} canEdit={canEdit} />;
  } else if (tab === "lokacija") {
    const { data, error } = await db.from("venue_locations").select("address, lat, lng").eq("workspace_id", workspace.workspaceId).maybeSingle();
    if (error) throw fail("floor-location", error);
    body = <VenueLocationEditor venueName={workspace.name} initial={toLocation(data)} canEdit={canEdit} />;
  } else if (tab === "rezervacije") {
    const [tables, reservations, plan, venue] = await Promise.all([
      db.from("floor_tables").select("id, name, seats, available").eq("workspace_id", workspace.workspaceId).order("created_at", { ascending: true }),
      db
        .from("table_reservations")
        .select("id, table_id, table_name, email, phone, note, status, starts_at, ends_at, guests, created_at")
        .eq("workspace_id", workspace.workspaceId)
        // Unconfirmed guest emails never reach the owner (Update 2.1, S3).
        .in("status", ["pending", "confirmed", "rejected", "done", "cancelled"])
        .order("starts_at", { ascending: false })
        .limit(200),
      db.from("floor_plans").select("reservation_minutes").eq("workspace_id", workspace.workspaceId).maybeSingle(),
      db.from("workspaces").select("reservations_public").eq("id", workspace.workspaceId).maybeSingle(),
    ]);
    if (tables.error) throw fail("floor-tables", tables.error);
    if (reservations.error) throw fail("floor-reservations", reservations.error);
    if (plan.error) throw fail("floor-plan", plan.error);
    if (venue.error) throw fail("floor-public", venue.error);
    const rows = (reservations.data ?? []) as (OwnerReservation & { table_id: string | null })[];
    // Table status right now: a confirmed or pending reservation whose slot covers this moment.
    const now = Date.now();
    const current = new Map<string | null, OwnerReservation["status"]>();
    for (const r of rows) {
      if ((r.status !== "confirmed" && r.status !== "pending") || Date.parse(r.starts_at) > now || Date.parse(r.ends_at) <= now) continue;
      if (current.get(r.table_id) !== "confirmed") current.set(r.table_id, r.status);
    }
    const ownerTables: OwnerTable[] = ((tables.data ?? []) as { id: string; name: string; seats: number; available: boolean }[]).map((t) => ({
      id: t.id,
      name: t.name,
      seats: t.seats,
      status: !t.available ? "unavailable" : current.get(t.id) === "confirmed" ? "reserved" : current.get(t.id) === "pending" ? "pending" : "free",
    }));
    body = <ReservationsPanel
        tables={ownerTables}
        reservations={rows}
        minutes={plan.data?.reservation_minutes ?? 120}
        canEdit={canEdit}
        isPublic={venue.data?.reservations_public === true}
        publicUrl={`${getSeoSiteUrl()}/rezervacije?lokal=${workspace.workspaceId}`}
      />;
  } else {
    const [{ data, error }, plan] = await Promise.all([
      db
        .from("floor_tables")
        .select("id, name, shape, seats, x, y, rotation, zone")
        .eq("workspace_id", workspace.workspaceId)
        .order("created_at", { ascending: true }),
      db.from("floor_plans").select("width, height, items").eq("workspace_id", workspace.workspaceId).maybeSingle(),
    ]);
    if (error) throw fail("floor-list", error);
    if (plan.error) throw fail("floor-plan", plan.error);
    body = (
      <FloorPlanEditor
        initialTables={((data ?? []) as FloorTableRow[]).map(toFloorTable)}
        initialRoom={toFloorRoom(plan.data)}
        canEdit={canEdit}
      />
    );
  }

  return (
    <FloorShell>
      <FloorHero />
      <StoloviTabs value={tab} />
      {body}
    </FloorShell>
  );
}
