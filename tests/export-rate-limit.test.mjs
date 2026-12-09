import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const loadTs = createRequire(import.meta.url)("./helpers/load-ts.cjs");

// Update 2.1 S13: exports share a per-user budget of 30 per 10 minutes.
test("the 31st export in the window gets 429 with the Serbian message", async () => {
  process.env.RATE_LIMIT_HMAC_KEY ??= "test-only-rate-limit-key-0123456789abcdef";
  const counts = new Map();
  const rpcBuckets = [];
  const { GET } = loadTs("app/api/haccp/export/route.ts", {
    "@/lib/server/action": { requireActionUser: async () => ({ user: { id: "user-1" }, supabase: {} }) },
    "@/lib/supabase/admin": {
      createAdminClient: () => ({
        rpc: async (fn, args) => {
          assert.equal(fn, "auth_rate_limit_hit");
          rpcBuckets.push(args.p_bucket);
          const key = `${args.p_bucket}:${args.p_key_hash}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
          return { data: counts.get(key) <= args.p_limit, error: null };
        },
      }),
    },
    "@/lib/admin/format": {},
    "@/lib/haccp/export-pdf": {},
    "@/lib/plan/entitlements": {},
    "@/lib/workspace/plan": {},
    "@/lib/workspace/server": {},
  });
  // No query: each allowed call stops at validation (400) after the limiter.
  const request = () => GET(new Request("http://localhost/api/haccp/export"));
  for (let i = 0; i < 30; i += 1) assert.equal((await request()).status, 400);
  const blocked = await request();
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json()).error.message, "Previše izvoza za kratko vreme. Pokušaj ponovo za nekoliko minuta.");
  assert.ok(rpcBuckets.includes("export:user"));
});
