import assert from "node:assert/strict";
import test from "node:test";
import loadTs from "./helpers/load-ts.cjs";

test("body limits count streamed UTF-8 bytes even without a length header", async () => {
  const { readBodyText, RequestBodyTooLarge } = loadTs("lib/security/body-size.ts");
  const request = () => new Request("http://localhost/api", { method: "POST", body: "žžž" });
  assert.equal(await readBodyText(request(), 6), "žžž");
  await assert.rejects(() => readBodyText(request(), 5), RequestBodyTooLarge);
});

test("oversized streams are cancelled before their remaining chunks are read", async () => {
  const { readBodyText, RequestBodyTooLarge } = loadTs("lib/security/body-size.ts");
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(20)); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(() => readBodyText(new Request("http://localhost/api", {
    method: "POST", body, duplex: "half", headers: { "content-length": "1" },
  }), 10), RequestBodyTooLarge);
  assert.equal(cancelled, true);
});

test("JSON readers reject excessive payloads with 413 and retain malformed-input validation", async () => {
  const { readJsonBody } = loadTs("lib/server/api.ts", {
    "@/lib/server/action": {}, "@/lib/security/rate-limit": {},
  });
  const request = (body) => new Request("http://localhost/api", { method: "POST", body });
  assert.equal((await readJsonBody(request('"too long"'), 5)).response.status, 413);
  assert.deepEqual(await readJsonBody(request("{")), { data: null });
  assert.deepEqual(await readJsonBody(request('{"n":1}')), { data: { n: 1 } });
});

test("HTTP errors distinguish auth, forbidden, validation, conflicts and rate limits", () => {
  const { actionHttpStatus } = loadTs("lib/server/api.ts", {
    "@/lib/server/action": {}, "@/lib/security/rate-limit": {},
  });
  for (const [code, status] of [["UNAUTHORIZED",401],["FORBIDDEN",403],["VALIDATION_ERROR",400],
    ["NOT_FOUND",404],["UPGRADE_REQUIRED",402],["VERSION_CONFLICT",409],["RATE_LIMITED",429],["INTERNAL_ERROR",500]]) {
    assert.equal(actionHttpStatus({ code }), status);
  }
});

test("API rate limiting uses the verified identity and blocks work after the limit", async () => {
  const seen = [];
  const auth = { user: { id: "verified-user" }, supabase: {} };
  const { requireApiUser } = loadTs("lib/server/api.ts", {
    "@/lib/server/action": { requireActionUser: async () => auth },
    "@/lib/security/rate-limit": { hitRateLimit: async (rule, id) => { seen.push([rule, id]); return false; } },
  });
  const result = await requireApiUser();
  assert.equal(result.error.code, "RATE_LIMITED");
  assert.equal(seen[0][1], "verified-user");
  assert.equal(seen[0][0].failClosed, true);
});

test("normativi reports surface database failures rather than valid empty sales", async () => {
  const { loadNormativiSales } = loadTs("lib/normativi/read.ts", {
    "@/lib/stock/saleFoodCost": {}, "@/lib/recipes/list-params": {},
  });
  await assert.rejects(() => loadNormativiSales({
    rpc: async () => ({ data: null, error: { code: "42501", message: "denied" } }),
    from() { throw new Error("must not fall back after access denial"); },
  }, "venue", "2026-12-01", "2026-12-02"), /denied|normativ/i);
});

test("API failures return sanitized JSON when report generation throws", async () => {
  const { withApiErrors } = loadTs("lib/server/api.ts", {
    "@/lib/server/action": {}, "@/lib/security/rate-limit": {},
  });
  const response = await withApiErrors(async () => { throw new Error("private database details"); })();
  assert.equal(response.status, 500);
  assert.equal((await response.json()).error.code, "INTERNAL_ERROR");
});

test("password-only sessions with an enrolled factor cannot enter server actions", async () => {
  let gateRead = false;
  const { requireActionUser } = loadTs("lib/server/action.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ auth: {
      getUser: async () => ({ data: { user: { id: "user", factors: [{ status: "verified" }] } }, error: null }),
      getClaims: async () => ({ data: { claims: { aal: "aal1" } }, error: null }),
    } }) },
    "@/lib/admin/gate": { getRequestGate: async () => { gateRead = true; }, gateBlocks: () => null },
  });
  const result = await requireActionUser();
  assert.equal(result.error.code, "FORBIDDEN");
  assert.equal(gateRead, false);
});

test("API actions reject refreshed sessions beyond the existing seven-day policy", async () => {
  const { requireActionUser } = loadTs("lib/server/action.ts", {
    "@/lib/supabase/server": { createClient: async () => ({ auth: {
      getUser: async () => ({ data: { user: { id: "user" } }, error: null }),
      getClaims: async () => ({ data: { claims: { aal: "aal1", amr: [{ timestamp: Date.now() / 1000 - 8 * 86400 }] } }, error: null }),
    } }) },
    "@/lib/admin/gate": { getRequestGate: async () => ({}), gateBlocks: () => null },
  });
  assert.equal((await requireActionUser()).error?.code, "UNAUTHORIZED");
});

test("middleware asks Auth for factors only when signed claims allow a pending MFA step", async () => {
  const { NextRequest } = await import("next/server.js");
  const run = async (claims, factors) => {
    let userCalls = 0;
    const { updateSession } = loadTs("lib/supabase/middleware.ts", {
      "@supabase/ssr": { createServerClient: () => ({ auth: {
        getClaims: async () => ({ data: { claims: { sub: "u", role: "authenticated", ...claims } }, error: null }),
        getUser: async () => { userCalls++; return { data: { user: { id: "u", factors } }, error: null }; },
        getSession: async () => ({ data: { session: { access_token: `x.${btoa(JSON.stringify(claims))}.y` } } }),
      } }) },
    });
    const result = await updateSession(new NextRequest("http://localhost/dashboard"));
    return { userCalls, mfaPending: result.mfaPending, user: Boolean(result.user) };
  };
  const verified = [{ status: "verified" }];
  assert.deepEqual(await run({ aal: "aal1", mfa_enrolled: false }, verified), { userCalls: 0, mfaPending: false, user: true });
  assert.deepEqual(await run({ aal: "aal2", mfa_enrolled: true }, verified), { userCalls: 0, mfaPending: false, user: true });
  assert.deepEqual(await run({ aal: "aal1", mfa_enrolled: true }, verified), { userCalls: 1, mfaPending: true, user: true });
  // Tokens minted before the hook added the claim keep the old Auth round trip.
  assert.deepEqual(await run({ aal: "aal1" }, verified), { userCalls: 1, mfaPending: true, user: true });
});

test("HACCP exports page through the server row cap instead of dropping records", async () => {
  let exported = 0;
  const record = { kind: "cleaning", point: "Kitchen", created_at: "2026-12-01T12:00:00Z" };
  const client = { from() {
    let start = 0;
    const q = {
      select() { return q; }, eq() { return q; }, gte() { return q; }, lt() { return q; },
      order() { return q; }, limit() { return q; }, range(from) { start = from; return q; },
      then(resolve) { resolve({ data: Array.from({ length: start === 0 ? 1000 : 1 }, () => record), error: null, count: 1001 }); },
    };
    return q;
  } };
  const { GET } = loadTs("app/api/haccp/export/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ user: { id: "u" }, supabase: client }), withApiErrors: (f) => f },
    "@/lib/workspace/server": { requireWorkspaceMember: async () => ({ supabase: client, workspaceId: "w", name: "Venue" }) },
    "@/lib/workspace/plan": { readWorkspacePlan: async () => "pro" },
    "@/lib/plan/entitlements": { getEntitlements: () => ({ haccp: true }) },
    "@/lib/admin/format": { belgradeLocalToIso: (value) => `${value}:00Z` },
    "@/lib/haccp/export-pdf": { buildHaccpPdf: async ({ entries }) => { exported = entries.length; return new Uint8Array([1]); } },
  });
  const response = await GET(new Request("http://localhost/api/haccp/export?from=2026-12-01&to=2026-12-02&workspaceId=11111111-2222-4333-8444-555555555555"));
  assert.equal(response.status, 200);
  assert.equal(exported, 1001);
});

test("allergen exports batch workspace authorization and preserve every selected recipe", async () => {
  const recipeA = "11111111-2222-4333-8444-555555555555";
  const recipeB = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  let rpcCalls = 0;
  let exported = [];
  const client = {
    from(table) {
      const result = table === "recipes" ? [{ id: recipeA, name: "A", workspace_id: "w1" }, { id: recipeB, name: "B", workspace_id: "w2" }]
        : table === "workspaces" ? { name: "Venue" } : [];
      const query = { select() { return query; }, in() { return query; }, eq() { return query; }, order() { return query; }, range() { return query; }, maybeSingle() { return query; },
        then(resolve) { resolve({ data: result, error: null }); } };
      return query;
    },
    async rpc(name) {
      rpcCalls++;
      if (name !== "workspace_feature_access") throw new Error("Unbatched authorization");
      return { data: [{ workspace_id: "w1", member_ok: true, has_feature: true }, { workspace_id: "w2", member_ok: true, has_feature: true }], error: null };
    },
  };
  const { GET } = loadTs("app/api/allergens/export/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ user: { id: "u" }, supabase: client }), withApiErrors: (f) => f },
    "@/lib/allergens/pdf": { buildAllergenPdf: async ({ recipes }) => { exported = recipes.map((r) => r.id); return new Uint8Array([1]); } },
  });
  const response = await GET(new Request(`http://localhost/api/allergens/export?recipes=${recipeA},${recipeB}`));
  assert.equal(response.status, 200);
  assert.equal(rpcCalls, 1);
  assert.deepEqual(exported, [recipeA, recipeB]);
});

test("allergen exports include matrix rows after the first thousand", async () => {
  const { ALLERGEN_CODES } = loadTs("lib/allergens/catalog.ts");
  const recipes = Array.from({ length: 80 }, (_, i) => ({ id: `${i.toString(16).padStart(8, "0")}-2222-4333-8444-555555555555`, name: `Recipe ${i}`, workspace_id: "w" }));
  const matrix = recipes.flatMap((recipe) => ALLERGEN_CODES.map((code) => ({ recipe_id: recipe.id, allergen_code: code, presence: "contains" })));
  let lastRecipeAllergens = 0;
  const client = {
    from(table) {
      let from = 0;
      let to = 999;
      const q = { select() { return q; }, in() { return q; }, eq() { return q; }, order() { return q; }, maybeSingle() { return q; },
        range(start, end) { from = start; to = end; return q; }, then(resolve) { resolve({ data: table === "recipes" ? recipes : table === "workspaces" ? { name: "Venue" } : matrix.slice(from, to + 1), error: null }); } };
      return q;
    },
    rpc: async () => ({ data: [{ workspace_id: "w", member_ok: true, has_feature: true }], error: null }),
  };
  const { GET } = loadTs("app/api/allergens/export/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ user: { id: "u" }, supabase: client }), withApiErrors: (f) => f },
    "@/lib/allergens/pdf": { buildAllergenPdf: async ({ recipes: rows }) => { lastRecipeAllergens = Object.keys(rows.at(-1).totals).length; return new Uint8Array([1]); } },
  });
  assert.equal((await GET(new Request(`http://localhost/api/allergens/export?recipes=${recipes.map((r) => r.id).join(",")}`))).status, 200);
  assert.equal(lastRecipeAllergens, 14);
});

test("allergen export refuses a partial selection", async () => {
  const recipeA = "11111111-2222-4333-8444-555555555555";
  const recipeB = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const client = {
    from() {
      const q = { select() { return q; }, in() { return q; }, then(resolve) {
        resolve({ data: [{ id: recipeA, name: "A", workspace_id: "w" }], error: null });
      } };
      return q;
    },
  };
  const { GET } = loadTs("app/api/allergens/export/route.ts", {
    "@/lib/server/api": { requireApiUser: async () => ({ user: { id: "u" }, supabase: client }), withApiErrors: (f) => f },
  });
  const response = await GET(new Request(`http://localhost/api/allergens/export?recipes=${recipeA},${recipeB}`));
  assert.equal(response.status, 404);
});

test("API requests without cookies reach JSON handlers and cannot be cached", async () => {
  const { NextRequest } = await import("next/server.js");
  const { middleware } = loadTs("middleware.ts", {
    "@/lib/admin/gate": {},
    "@/lib/admin/invite": { ADMIN_INVITE_PATH: "/admin/invite" },
    "@/lib/admin/roles": {},
    "@/lib/admin/settings": { isMaintenanceEnabledCached: async () => false },
    "@/lib/auth/safe-redirect": {}, "@/lib/auth/origin": {},
    "@/lib/security/csp": { createCspNonce: () => "nonce", buildCsp: () => "test", NONCE_HEADER: "x-nonce", CSP_HEADER: "content-security-policy" },
    "@/lib/security/headers": { applySecurityHeaders() {} },
    "@/lib/supabase/middleware": { updateSession() { throw new Error("API auth belongs to the handler"); } },
  });
  const response = await middleware(new NextRequest("http://localhost/api/normativi/data"));
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("x-middleware-next"), "1");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});
