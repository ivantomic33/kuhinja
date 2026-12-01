import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { expect, it } from "vitest";
import { getEntitlements } from "@/lib/plan/entitlements";
import { loadPlanUsage, usageValue } from "@/lib/plan/usage-server";

function countingClient(counts: Map<string, number>, requests: string[]) {
  return createSupabaseClient("https://settings.test", "test-key", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(typeof input === "string" ? input : input.toString());
        const table = url.pathname.split("/").at(-1)!;
        requests.push(`${init?.method} ${table}${url.searchParams.get("venue_id") ? " venue" : ""}`);
        const count = counts.get(table);
        if (count === undefined) throw new Error(`Unexpected request ${url.pathname}`);
        return new Response(null, { headers: { "content-range": `0-0/${count}` } });
      },
    },
  });
}

it.each(["free", "starter", "pro", "business"] as const)("counts only the capped usage rows on %s", async (plan) => {
  const counts = new Map([["recipes", 2], ["ingredients", 7], ["stock_levels", 4], ["checklist_templates", 1]]);
  const requests: string[] = [];
  const rows = await loadPlanUsage({
    supabase: countingClient(counts, requests),
    plan,
    venueId: "venue-1",
    members: { used: 1, max: getEntitlements(plan).maxMembers },
  });
  const flags = getEntitlements(plan);
  const capped = [
    ["recipes", flags.maxRecipes],
    ["ingredients", flags.maxIngredients],
    ["stock_levels venue", flags.maxStockItems],
    ["checklist_templates venue", flags.maxShiftTemplates],
  ].filter(([, max]) => Number.isFinite(max)).map(([table]) => `HEAD ${table}`);
  expect(requests.sort()).toEqual(capped.sort());
  expect(rows.map((row) => row.key)).toEqual(["recipes", "ingredients", "stock", "templates", "members"]);
  const recipes = rows[0]!;
  expect(usageValue(recipes)).toBe(Number.isFinite(flags.maxRecipes) ? `2 / ${flags.maxRecipes}` : "bez limita");
  expect(usageValue(rows[4]!)).toBe(`1 / ${flags.maxMembers}`);
});
