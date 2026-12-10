import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

const venueId = "11111111-1111-4111-8111-111111111111";
const workspaceId = "22222222-2222-4222-8222-222222222222";
const userId = "33333333-3333-4333-8333-333333333333";
const actionError = (code, message) => ({ error: { code, message } });
const actions = {
  actionError, actionData: (data) => ({ data }),
  parseActionInput: (schema, value) => {
    const result = schema.safeParse(value);
    return result.success ? { data: result.data } : actionError("VALIDATION_ERROR", "invalid");
  },
  internalError: () => actionError("INTERNAL_ERROR", "generic"),
};

function dbFor(tables, rpc = async () => ({ data: null, error: null })) {
  return {
    rpc,
    from(table) {
      const state = { table, filters: [], limit: Infinity, insert: null, update: null };
      const query = new Proxy({}, {
        get(_, method) {
          if (method === "then") return (resolve, reject) => Promise.resolve().then(() => {
            const source = tables[table];
            if (typeof source === "function") return source(state);
            const rows = (source ?? []).filter((row) => state.filters.every(([key, value]) => key.includes(".") || row[key] === value));
            if (state.update) rows.forEach((row) => Object.assign(row, state.update));
            return { data: state.single ? rows[0] ?? null : rows.slice(0, state.limit), count: rows.length, error: null };
          }).then(resolve, reject);
          return (...args) => {
            if (method === "eq") state.filters.push(args);
            if (method === "limit") state.limit = args[0];
            if (method === "insert") state.insert = args[0];
            if (method === "update") state.update = args[0];
            if (method === "single" || method === "maybeSingle") state.single = true;
            return query;
          };
        },
      });
      return query;
    },
  };
}

test("an invited chef may create an ingredient in the paid workspace", async () => {
  const supabase = dbFor({
    venues: [{ id: venueId, workspace_id: workspaceId }],
    ingredients: (state) => ({ data: { id: "ingredient", ...state.insert, version: 1 }, error: null }),
  });
  const auth = { user: { id: userId }, supabase };
  const mod = loadTs("lib/plan/actions.ts", {
    "@/lib/server/action": { ...actions, requireActionUser: async () => auth, requireVenueOwner: async () => actionError("FORBIDDEN", "owner only") },
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ ...auth, workspaceId, role: "chef" }) },
    "@/lib/plan/server-enforce": { assertCanCreateIngredient: async () => true },
  });
  const result = await mod.createIngredientAction({ venue_id: venueId, name: "Flour", unit: "kg", price: 100, waste_percent: 0 });
  assert.equal(result.data?.name, "Flour");
});

test("a Free invited member uses the workspace owner's paid creation limits", async () => {
  const supabase = dbFor({ venues: [{ id: venueId, workspace_id: workspaceId }], ingredients: Array.from({ length: 30 }, () => ({ venue_id: venueId })) }, async (name) => ({ data: name === "workspace_plan" ? "pro" : null, error: null }));
  const mod = loadTs("lib/plan/server-enforce.ts", {
    "@/lib/server/action": actions,
    "@/lib/billing/guard": {},
    "@/lib/supabase/plan-server": { readUserPlan: async () => ({ plan: "free" }) },
  });
  assert.equal(await mod.assertCanCreateIngredient({ user: { id: userId }, supabase }, venueId), true);
});

test("stock refresh keeps 250 target workspace ingredients and excludes other workspaces", async () => {
  const rows = Array.from({ length: 250 }, (_, index) => ({ id: String(index), workspace_id: workspaceId, name: "Flour", unit: "kg", price: 1, stock_levels: [] }));
  rows.unshift({ id: "other", workspace_id: "other-workspace", name: "Other", unit: "kg", price: 1, stock_levels: [] });
  const supabase = dbFor({ venues: [{ id: venueId, workspace_id: workspaceId }], ingredients: rows });
  const mod = loadTs("lib/stock/read.ts", {
    "@/lib/supabase/client": { createClient: () => supabase },
    "./actions": { mergeStockRows: ({ ingredients }) => ingredients },
  });
  const result = await mod.fetchStockRows(venueId);
  assert.equal(result.length, 250);
  assert.equal(result.some((row) => row.id === "other"), false);
});

test("primary venue fallback uses the active workspace", async () => {
  const supabase = dbFor({ venues: [{ id: "wrong", workspace_id: "other" }, { id: venueId, workspace_id: workspaceId }] });
  const mod = loadTs("lib/domain/venue.ts", {
    "@/lib/supabase/client": { createClient: () => supabase },
    "@/lib/workspace/actions": { getActiveVenueIdAction: async () => ({ data: { venueId } }) },
  });
  assert.equal(await mod.getPrimaryVenueId(), venueId);
});

test("a Free cook may log HACCP in a Pro workspace", async () => {
  const supabase = dbFor({ haccp_entries: () => ({ data: { id: "entry" }, error: null }) }, async () => ({ data: "pro", error: null }));
  const mod = loadTs("lib/haccp/actions.ts", {
    "@/lib/server/action": actions,
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ user: { id: userId }, supabase, workspaceId }) },
    "@/lib/supabase/plan-server": { readUserPlan: async () => ({ plan: "free" }) },
  });
  const result = await mod.addHaccpEntry({ kind: "cleaning", workspaceId, point: "Counter" });
  assert.equal(result.data?.id, "entry");
});

test("ingredient import capacity follows the target workspace plan", async () => {
  const supabase = dbFor({ ingredients: Array.from({ length: 30 }, (_, index) => ({ id: String(index), workspace_id: workspaceId, name: "Flour", unit: "kg", price: 1 })), suppliers: [] }, async () => ({ data: "pro", error: null }));
  const mod = loadTs("lib/ingredients/excel-import-server.ts", {
    "@/lib/supabase/plan-server": { getPlan: async () => "free" },
    "@/lib/trebovanje/load": { loadActiveVenueId: async () => venueId },
  });
  const result = await mod.loadImportContext(supabase, workspaceId);
  assert.equal(result.remaining, Infinity);
});

for (const [file, method, input] of [
  ["lib/pos-import/actions.ts", "listPosImports", { workspaceId }],
  ["lib/waste/actions.ts", "addWasteCorrection", { entryId: venueId }],
  ["lib/allergens/actions.ts", "setIngredientAllergens", { ingredientId: venueId, items: [] }],
]) {
  test(`${file} hides unexpected database failure details`, async () => {
    const error = { code: "XX000", message: "private_constraint_table_secret" };
    const supabase = dbFor({ pos_imports: () => ({ data: null, error }) }, async () => ({ data: null, error }));
    const auth = { user: { id: userId }, supabase };
    const mod = loadTs(file, {
      "@/lib/server/action": { ...actions, requireActionUser: async () => auth },
      "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ ...auth, workspaceId }), resolveActiveWorkspace: async () => null },
    });
    const result = await mod[method](input);
    assert.equal(result.error?.code, "INTERNAL_ERROR");
    assert.equal(result.error?.message, "generic");
  });
}

test("a busy Google sync lease prevents another provider request", async () => {
  const supabase = dbFor({}, async () => ({ data: null, error: null }));
  const mod = loadTs("lib/reviews/google-server.ts", {
    "@/lib/supabase/admin": {},
    "@/lib/email/resend": {},
    "@/lib/seo/site": {},
    "@/lib/reviews/token-crypto": { decryptToken: () => "refresh" },
  });
  await assert.rejects(() => mod.syncConnection(supabase, {
    id: venueId, workspace_id: workspaceId, status: "active", location_name: "accounts/1/locations/2", token_ciphertext: "token", last_sync_at: null,
  }), (error) => error.name === "GoogleSyncBusyError");
});

test("Google reply persistence errors are reported after the provider accepts", async () => {
  const connection = { id: venueId, workspace_id: workspaceId, status: "active", location_name: "accounts/1/locations/2", token_ciphertext: "token" };
  const admin = dbFor({
    google_connections: [connection],
    google_reviews: (state) => state.single
      ? { data: { id: venueId, google_review_id: "review" }, error: null }
      : { data: null, error: { code: "XX000", message: "private" } },
  }, async () => ({ data: null, error: { code: "XX000", message: "private" } }));
  const mod = loadTs("lib/reviews/actions.ts", {
    "next/cache": { revalidatePath() {} },
    "@/lib/server/action": actions,
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ workspaceId, supabase: { rpc: async () => ({ data: true }) } }) },
    "@/lib/reviews/google-server": { reviewsAdmin: () => admin, openToken: () => "refresh", accessTokenFor: async () => "access", putReply: async () => {}, GoogleApiError: class extends Error {} },
  });
  const result = await mod.replyToReview({ reviewId: venueId, comment: "Thank you" });
  assert.equal(result.error?.code, "INTERNAL_ERROR");
});

test("reservation recipients are loaded concurrently", async () => {
  let started = 0;
  const release = [];
  const admin = dbFor({ workspace_members: [{ workspace_id: workspaceId, user_id: "one" }, { workspace_id: workspaceId, user_id: "two" }] });
  admin.auth = { admin: { getUserById: () => { started++; return new Promise((resolve) => release.push(() => resolve({ data: { user: { email: "owner@example.test" } } }))); } } };
  const mod = loadTs("lib/floor/reservation-email.ts", {
    "@/lib/email/resend": { escapeHtml: (x) => x, sendResendEmail: async () => true },
    "@/lib/seo/site": { getSeoSiteUrl: () => "https://example.test" },
  });
  const result = mod.emailReservationOwner(admin, workspaceId, { venue: "Test", table: "1", seats: 4, startsAt: "2027-01-01T10:00:00Z", guests: 2, email: "guest@example.test", phone: "123", note: "" });
  await new Promise((resolve) => setImmediate(resolve));
  const concurrent = started;
  release.splice(0).forEach((resolve) => resolve());
  await new Promise((resolve) => setImmediate(resolve));
  release.splice(0).forEach((resolve) => resolve());
  await result;
  assert.equal(concurrent, 2);
});

test("recipe list insights use the venue workspace subscription", async () => {
  const supabase = dbFor({ venues: [{ id: venueId, workspace_id: workspaceId }] }, async () => ({ data: "pro", error: null }));
  const mod = loadTs("lib/recipes/actions.ts", {
    "@/lib/server/action": { ...actions, requireActionUser: async () => ({ supabase }) },
    "@/lib/supabase/plan-server": { getPlan: async () => "free" },
    "@/lib/recipes/list-server": { fetchRecipeListPageWithCosts: async (_db, _params, insights) => ({ insights }) },
  });
  const result = await mod.listRecipesAction({ venueId });
  assert.equal(result.data?.insights, true);
});

test("normativi page unlocks the paid workspace and selects only its venues", async () => {
  const supabase = dbFor({ venues: [{ id: "wrong", name: "Wrong", workspace_id: "other" }, { id: venueId, name: "Right", workspace_id: workspaceId }] }, async (name) => ({ data: name === "workspace_plan" ? "pro" : [], error: null }));
  const mod = loadTs("app/(app)/normativi/page.tsx", {
    "@/components/normativi/NormativiWorkspace": { NormativiWorkspace: "normativi" },
    "@/lib/supabase/server": { createClient: async () => supabase },
    "@/lib/supabase/plan-server": { getPlan: async () => "free" },
    "@/lib/workspace/server": { requirePageRole: async () => ({ workspaceId }), resolveActiveWorkspace: async () => ({ workspaceId }) },
  });
  const result = await mod.default();
  assert.equal(result.props.locked, false);
  assert.equal(result.props.initialVenueId, venueId);
});

test("kitchen client plan follows the active workspace owner", async () => {
  const supabase = dbFor({ profiles: [{ id: userId, full_name: "Chef", paddle_customer_id: null, plan_expires_at: null }] });
  supabase.auth = { getUser: async () => ({ data: { user: { id: userId, email: "chef@example.test" } } }) };
  const mod = loadTs("lib/hooks/usePlan.ts", {
    "@/lib/supabase/client": { createClient: () => supabase },
    "@/lib/workspace/actions": { getActiveWorkspacePlanAction: async () => ({ data: { plan: "pro" } }) },
  });
  assert.equal((await mod.fetchPlanDetails()).plan, "pro");
});

test("shell navigation unlocks the paid workspace for an invited chef", async () => {
  const supabase = dbFor({ profiles: [{ id: userId, full_name: "Chef" }], venues: [{ workspace_id: workspaceId, name: "Restaurant" }] }, async () => ({ data: "pro", error: null }));
  const mod = loadTs("lib/layout/shell-data.ts", {
    "@/components/layout/shell-types": { initialsFrom: () => "C" },
    "@/lib/workspace/server": { resolveActiveWorkspace: async () => ({ workspaceId, role: "chef" }) },
    "@/lib/trebovanje/load": { sharedTrebovanjeCount: async () => 0 },
  });
  const result = await mod.loadShellContext(supabase, { userId, email: "chef@example.test", metadataName: null, plan: "free", isAdmin: false });
  assert.equal(result.plan, "pro");
});

test("dashboard chooses and counts only the active workspace", async () => {
  const supabase = dbFor({
    venues: [{ id: "wrong", name: "Wrong", workspace_id: "other" }, { id: venueId, name: "Right", workspace_id: workspaceId }],
    ingredients: [{ id: "wrong", workspace_id: "other", venue_id: "wrong" }, { id: "right", name: "Flour", workspace_id: workspaceId, venue_id: venueId, price: 1 }],
  });
  const mod = loadTs("lib/dashboard/load.ts", { "@/lib/trebovanje/load": { sharedTrebovanjeCount: async () => null } });
  const result = await mod.loadDashboard({ supabase, user: Promise.resolve(null), plan: Promise.resolve("free"), workspaceId });
  assert.equal(result.venueId, venueId);
  assert.equal(result.data.ingredientCount, 1);
  assert.equal(result.data.ingredients[0]?.id, "right");
});

test("an old Google worker cannot mark a newly connected account revoked", async () => {
  const current = { id: venueId, token_ciphertext: "new-token", location_name: "accounts/1/locations/3", status: "active" };
  const supabase = dbFor({ google_connections: [current] });
  const mod = loadTs("lib/reviews/google-server.ts", { "@/lib/supabase/admin": {}, "@/lib/email/resend": {}, "@/lib/seo/site": {} });
  await mod.markConnectionError(supabase, venueId, "revoked", true, { tokenCiphertext: "old-token", locationName: "accounts/1/locations/2", claim: "old-claim" });
  assert.equal(current.status, "active");
  assert.equal(current.last_error, undefined);
});
