import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Plan } from "@/lib/supabase/plan";

/** Returns only the plan label; billing details remain private to the owner. */
export async function readWorkspacePlan(client: SupabaseClient, workspaceId: string): Promise<Plan> {
  const { data, error } = await client.rpc("workspace_plan", { p_workspace_id: workspaceId });
  const parsed = z.enum(["free", "pro", "business"]).safeParse(data);
  if (error || !parsed.success) throw new Error("Prava radnog prostora nisu dostupna.");
  return parsed.data;
}
