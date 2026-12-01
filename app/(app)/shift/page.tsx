import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ShiftEmpty } from "@/components/shift/ShiftEmpty";
import { canSeeCosts } from "@/lib/auth/permissions";
import { SHIFT_TEMPLATE_COOKIE, pickShiftTemplate, todayLead } from "@/lib/shift/template-cookie";
import { createClient } from "@/lib/supabase/server";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

/** /shift → last opened template (cookie), else first by name; empty state when none (§8, §9.5). */
export default async function ShiftIndex() {
  const [supabase, active, jar] = await Promise.all([createClient(), resolveActiveWorkspace(), cookies()]);
  const { data, error } = await supabase.from("checklist_templates").select("id, name, venue_id").order("name");
  if (error) throw error;
  const target = pickShiftTemplate(data ?? [], jar.get(SHIFT_TEMPLATE_COOKIE)?.value ?? null);
  if (target) redirect(`/shift/${target}`);

  const isChef = active ? canSeeCosts(active.role) : true;
  let venueId: string | null = null;
  if (isChef) {
    const { data: venues } = await supabase.from("venues").select("id").order("created_at", { ascending: true }).limit(1);
    venueId = venues?.[0]?.id ?? null;
  }
  return <ShiftEmpty isChef={isChef} venueId={venueId} todayLabel={todayLead(new Date())} />;
}
