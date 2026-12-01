import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { expect, test, vi } from "vitest";
import { seed } from "../../scripts/qa/seed.mjs";

vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));

test("QA seed creates a fresh workspace with connected catalog and operational records", async () => {
  const ownerId = randomUUID();
  const venueId = randomUUID();
  const workspaceId = randomUUID();
  const accounts: Array<{ email: string }> = [];
  const tables = new Map<string, Record<string, unknown>[]>();
  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET") {
      res.end(JSON.stringify({ id: venueId, workspace_id: workspaceId }));
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    accounts.push(JSON.parse(body));
    res.end(JSON.stringify({ id: ownerId }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP listener");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `http://127.0.0.1:${address.port}`);
    vi.stubEnv("SUPABASE_DB_URL", "postgresql://127.0.0.1/postgres");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", randomUUID());
    const summary = await seed();
    const second = await seed();
    expect(summary.email).not.toBe(second.email);
    expect(summary.email).toMatch(/^qa-.+@treuplate\.test$/);
    expect(accounts.map((account) => account.email)).toEqual([summary.email, second.email]);

    const sql = String(vi.mocked(execFileSync).mock.calls[1][2]?.input);
    expect(sql.trim()).toMatch(/^begin;[\s\S]*commit;$/);
    for (const [, table, payload] of sql.matchAll(/jsonb_populate_recordset\(null::public\.(\w+), convert_from\(decode\('([0-9a-f]+)'/g)) {
      tables.set(table, JSON.parse(Buffer.from(payload, "hex").toString("utf8")));
    }
    expect(tables.get("manual_entitlements")?.[0]).toMatchObject({ user_id: ownerId, plan: "business" });
    expect(tables.get("legal_consents")?.map((row) => row.document)).toEqual(["terms", "privacy"]);
    const ingredients = tables.get("ingredients")!;
    const recipes = tables.get("recipes")!;
    expect(ingredients).toHaveLength(500);
    expect(recipes).toHaveLength(100);
    expect([...ingredients, ...recipes].every((row) => row.venue_id === venueId && row.workspace_id === workspaceId)).toBe(true);
    const items = tables.get("recipe_items")!;
    expect(new Set(items.map((item) => item.recipe_id))).toEqual(new Set(recipes.map((recipe) => recipe.id)));
    expect(new Set(items.map((item) => item.ingredient_id))).toEqual(new Set(ingredients.map((ingredient) => ingredient.id)));
    for (const table of ["stock_levels", "waste_entries", "purchase_orders", "stock_requests", "recipe_sales", "checklist_templates", "schedule_assignments"]) {
      expect(tables.get(table)?.length).toBeGreaterThan(0);
    }
  } finally {
    vi.unstubAllEnvs();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
